import type { AssetManager, SpriteKey } from '../assets/AssetManager';
import {
  CONSUMABLE_MAP,
  ENEMY_MAP,
  HERO_MAP,
  getTowerStats,
} from '../config';
import type { PathSystem } from '../core/PathSystem';
import type {
  EnemyInstance,
  GameState,
  HeroInstance,
  SoldierInstance,
  Vec2,
} from '../types';
import type { AnimationController } from './AnimationController';
import { BossRigRenderer } from './BossRigRenderer';
import { AshDrakeRigRenderer } from './AshDrakeRigRenderer';
import { CalderaBossRigRenderer } from './CalderaBossRigRenderer';
import { VolcanicRigRenderer } from './VolcanicRigRenderer';
import { getFilteredSprite } from './SpriteFilterCache';
import type { Camera } from './Camera';
import { drawCartoonBuildPlot } from './CartoonSprites';
import { EnemyArtRenderer } from './EnemyArtRenderer';
import { HeroArtRenderer } from './HeroArtRenderer';
import {
  type BakedMapArt,
  bakeMapTerrain,
  drawBakedProp25D,
  drawFortress25D,
} from './MapArtBaker';
import { SoldierArtRenderer } from './SoldierArtRenderer';
import { FrostEmperorRigRenderer } from './FrostEmperorRigRenderer';
import { FrostTitanRigRenderer } from './FrostTitanRigRenderer';
import { HighlandRigRenderer } from './HighlandRigRenderer';
import { IceGruntRigRenderer } from './IceGruntRigRenderer';
import { IceMageRigRenderer } from './IceMageRigRenderer';
import { IceRamRigRenderer } from './IceRamRigRenderer';
import { IceWyvernRigRenderer } from './IceWyvernRigRenderer';
import { IgnisBossRigRenderer } from './IgnisBossRigRenderer';
import { MechanicRigRenderer } from './MechanicRigRenderer';
import { MedusaRigRenderer } from './MedusaRigRenderer';
import { PirateBossRigRenderer } from './PirateBossRigRenderer';
import { AbyssalRigRenderer } from './AbyssalRigRenderer';
import { DesertRigRenderer } from './DesertRigRenderer';
import { NecropolisRigRenderer } from './NecropolisRigRenderer';
import { TowerArtRenderer } from './TowerArtRenderer';
import type { VFXSystem } from './VFXSystem';
import { drawWrithingVineSnare } from './VineArtRenderer';
import { YetiHunterRigRenderer } from './YetiHunterRigRenderer';

interface YRenderItem {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pathSystem: PathSystem;
  private readonly assets: AssetManager;
  private readonly camera: Camera;
  private readonly anim: AnimationController;
  private readonly vfx: VFXSystem;
  private readonly towerArt = new TowerArtRenderer();
  private readonly heroArt = new HeroArtRenderer();
  private readonly enemyArt = new EnemyArtRenderer();
  private readonly soldierArt = new SoldierArtRenderer();
  private readonly bossRig = new BossRigRenderer();
  private readonly ashDrakeRig = new AshDrakeRigRenderer();
  private readonly calderaBossRig = new CalderaBossRigRenderer();
  private readonly volcanicRig = new VolcanicRigRenderer();
  private readonly medusaRig = new MedusaRigRenderer();
  private readonly pirateBossRig = new PirateBossRigRenderer();
  private readonly frostEmperorRig = new FrostEmperorRigRenderer();
  private readonly frostTitanRig = new FrostTitanRigRenderer();
  private readonly iceGruntRig = new IceGruntRigRenderer();
  private readonly iceMageRig = new IceMageRigRenderer();
  private readonly iceRamRig = new IceRamRigRenderer();
  private readonly iceWyvernRig = new IceWyvernRigRenderer();
  private readonly ignisBossRig = new IgnisBossRigRenderer();
  private readonly mechanicRig = new MechanicRigRenderer();
  private readonly highlandRig = new HighlandRigRenderer();
  private readonly abyssalRig = new AbyssalRigRenderer();
  private readonly desertRig = new DesertRigRenderer();
  private readonly necroRig = new NecropolisRigRenderer();
  private readonly yetiHunterRig = new YetiHunterRigRenderer();
  private readonly terrakWallImg = new Image();
  private readonly ignisBrambleWallImg = new Image();
  private readonly ignisBloomOpenImg = new Image();
  private readonly ignisBloomClosedImg = new Image();
  private readonly tsarBombaImg = new Image();
  private readonly renderScale: number;

  private bakedArt: BakedMapArt | null = null;
  private bakedMapId: string | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    pathSystem: PathSystem,
    assets: AssetManager,
    camera: Camera,
    anim: AnimationController,
    vfx: VFXSystem,
  ) {
    // Supersample main battlefield canvas at 2x HiDPI so forest foliage, heroes & terrain stay razor-sharp!
    this.renderScale = Math.min(2, Math.max(window.devicePixelRatio || 1, 1.5));
    const baseW = canvas.width || 1040;
    const baseH = canvas.height || 680;
    canvas.width = Math.round(baseW * this.renderScale);
    canvas.height = Math.round(baseH * this.renderScale);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D Canvas context not available');
    }
    this.ctx = ctx;
    this.pathSystem = pathSystem;
    this.assets = assets;
    this.camera = camera;
    this.anim = anim;
    this.vfx = vfx;
    this.terrakWallImg.src = 'assets/vfx/terrak_last_bastion.png';
    this.ignisBrambleWallImg.src = 'assets/vfx/ignis_bramble_wall.png';
    this.ignisBloomOpenImg.src = 'assets/vfx/ignis_bloom_open.png';
    this.ignisBloomClosedImg.src = 'assets/vfx/ignis_bloom_closed.png';
    this.tsarBombaImg.src = 'assets/vfx/tsar_bomba_bomb.png';

    // Rebake terrain automatically if Chromium GPU context is ever lost and restored
    canvas.addEventListener('contextlost', (e) => {
      e.preventDefault();
      this.bakedArt = null;
      this.bakedMapId = null;
    });
    canvas.addEventListener('contextrestored', () => {
      this.bakedArt = null;
      this.bakedMapId = null;
    });
  }

  private ensureBakedTerrain(state: GameState): void {
    const targetW = Math.round(state.map.width * this.renderScale);
    const targetH = Math.round(state.map.height * this.renderScale);
    if (this.ctx.canvas.width !== targetW || this.ctx.canvas.height !== targetH) {
      this.ctx.canvas.width = targetW;
      this.ctx.canvas.height = targetH;
    }
    if (this.bakedArt && this.bakedMapId === state.map.id) return;
    this.bakedArt = bakeMapTerrain(state.map);
    this.bakedMapId = state.map.id;
  }

  render(state: GameState): void {
    this.ensureBakedTerrain(state);
    const ctx = this.ctx;
    const baked = this.bakedArt!;

    // 0. Hard-reset Canvas state to HiDPI supersampled scale & clear full framebuffer every frame
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#dfaa49';
    ctx.fillRect(0, 0, state.map.width, state.map.height);

    ctx.save();
    // 1. Dynamic Spring Camera Transform (Damped Harmonic Screen Shake + Zoom Pulse)
    this.camera.applyTransform(ctx);

    // 2. Ground Plane (2x supersampled GPU-eviction-proof PNG Image snapshot; fallback to offscreen canvas)
    if (baked.groundImage.complete && baked.groundImage.naturalWidth > 0) {
      ctx.drawImage(baked.groundImage, 0, 0, state.map.width, state.map.height);
    } else {
      ctx.drawImage(baked.groundCanvas, 0, 0, state.map.width, state.map.height);
    }
    this.drawAnimatedRiverSparkles(state);
    this.vfx.renderGroundDecals(ctx);
    this.drawPathFlowArrows(state);
    this.drawPortalLabels(state);
    this.drawBuildNodes(state);
    this.drawSelectionRanges(state);
    this.drawRallyPreview(state);
    this.drawConsumablePreview(state);
    this.drawSkillPreview(state);
    this.drawZones(state);
    this.drawProjectileGroundShadowsAndTelegraphs(state);

    // 3. Unified 2.5D Y-Sorted Scene Pass (Trees, 3D Cliffs, Ruins, Fortress, Towers, Soldiers, Ground Enemies!)
    this.drawYSortedWorld(state, baked);

    // 4. Airborne & Foreground VFX Pass (Flying Enemies, Hero Always-On-Top, Rally Flags, Projectiles, Lightning, Slash Arcs, Particles, Damage Numbers)
    this.drawFlyingEnemies(state);
    if (state.hero) {
      this.drawHero(state.hero, state);
    }
    this.drawRallyFlags(state);
    this.drawProjectiles(state);
    this.drawEffects(state);
    this.vfx.renderForegroundVfx(ctx);
    this.drawParticles(state);
    this.drawFloatingTexts(state);
    this.drawDriftingClouds(state);
    ctx.restore();

    // 5. Unshaken Boss Vignette, Portal 10s Wave Warning Medallions & Mode Banner
    ctx.save();
    this.drawBossSpawnVignette(state);
    this.drawWaveWarningBadges(state);
    this.drawModeBanner(state);
    ctx.restore();
  }

  private drawYSortedWorld(state: GameState, baked: BakedMapArt): void {
    const queue: YRenderItem[] = [];
    const time = state.elapsedTime;

    // Static 2.5D props (swaying trees, 3D cliffs, stone ruins)
    for (const prop of baked.props) {
      queue.push({
        sortY: prop.sortY,
        draw: (c) => drawBakedProp25D(c, prop, time),
      });
    }

    // Exit Citadel(s) / Mechanic Core Gate(s)
    const exits =
      state.map.exitPoints && state.map.exitPoints.length > 0
        ? state.map.exitPoints
        : [state.map.exitPoint];
    const mapTheme = state.map.theme ?? 'highland';
    const isIllustratedExitMap =
      mapTheme === 'highland' ||
      mapTheme === 'mechanic' ||
      mapTheme === 'volcanic' ||
      mapTheme === 'glacial' ||
      mapTheme === 'necropolis' ||
      mapTheme === 'desert' ||
      mapTheme === 'abyssal' ||
      mapTheme === 'sky' ||
      mapTheme === 'sakura';
    const isMechanicMap = state.map.theme === 'mechanic';
    const castleKey =
      state.map.theme === 'necropolis'
        ? 'castle_necropolis'
        : state.map.theme === 'volcanic'
          ? 'castle_volcanic'
          : 'castle';
    const hasLocalCastle =
      !isMechanicMap &&
      (this.assets.getSource(castleKey) === 'local' || this.assets.getSource('castle') === 'local');
    for (const exit of exits) {
      queue.push({
        sortY: exit.y + 38,
        draw: (c) => {
          if (isIllustratedExitMap) {
            const cx = Math.min(exit.x, state.map.width - (state.map.isCastleDefense ? 70 : 30));
            const plaqueY = exit.y + 28;
            c.save();
            if (state.map.isCastleDefense) {
              const hpRatio = Math.max(0, Math.min(1, state.lives / Math.max(1, state.maxLives)));
              c.fillStyle = 'rgba(15, 23, 42, 0.94)';
              c.strokeStyle = '#f472b6';
              c.lineWidth = 2;
              c.beginPath();
              c.roundRect(cx - 64, plaqueY, 128, 30, 6);
              c.fill();
              c.stroke();
              c.fillStyle = '#1e293b';
              c.fillRect(cx - 56, plaqueY + 19, 112, 6);
              c.fillStyle = hpRatio > 0.5 ? '#4ade80' : hpRatio > 0.25 ? '#facc15' : '#ef4444';
              c.fillRect(cx - 56, plaqueY + 19, Math.round(112 * hpRatio), 6);
              c.fillStyle = '#fce7f3';
              c.font = 'bold 11px system-ui, sans-serif';
              c.textAlign = 'center';
              c.fillText(`🏰 ${state.lives.toLocaleString()}`, cx, plaqueY + 14);
            } else {
              c.fillStyle = 'rgba(18, 16, 20, 0.92)';
              c.strokeStyle = isMechanicMap ? '#38bdf8' : '#eab308';
              c.lineWidth = 2;
              c.beginPath();
              c.roundRect(cx - 24, plaqueY, 48, 21, 5);
              c.fill();
              c.stroke();
              c.fillStyle = '#fca5a5';
              c.font = 'bold 12px system-ui, sans-serif';
              c.textAlign = 'center';
              c.fillText(`♥ ${state.lives}`, cx, plaqueY + 15);
            }
            c.restore();
            return;
          }
          if (isMechanicMap) {
            // 2.5D Mechanic City Energy Core Finish Gate
            c.save();
            c.translate(exit.x, exit.y);
            c.fillStyle = 'rgba(2, 6, 23, 0.58)';
            c.beginPath();
            c.ellipse(0, 26, 46, 18, 0, 0, Math.PI * 2);
            c.fill();

            // Titanium octagonal core pedestal
            c.fillStyle = '#334155';
            c.strokeStyle = '#0f172a';
            c.lineWidth = 2.4;
            c.beginPath();
            c.roundRect(-34, -26, 68, 52, 8);
            c.fill();
            c.stroke();

            // Brushed steel inner frame
            c.fillStyle = '#1e293b';
            c.strokeStyle = '#64748b';
            c.lineWidth = 1.8;
            c.beginPath();
            c.roundRect(-26, -18, 52, 36, 5);
            c.fill();
            c.stroke();

            // Pulsing cyan plasma core
            const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
            const g = c.createRadialGradient(0, 0, 2, 0, 0, 24);
            g.addColorStop(0, `rgba(224, 242, 254, ${pulse})`);
            g.addColorStop(0.45, `rgba(56, 189, 248, ${0.85 * pulse})`);
            g.addColorStop(1, 'rgba(14, 165, 233, 0)');
            c.fillStyle = g;
            c.beginPath();
            c.arc(0, 0, 24, 0, Math.PI * 2);
            c.fill();

            c.fillStyle = '#38bdf8';
            c.strokeStyle = '#e0f2fe';
            c.lineWidth = 2;
            c.beginPath();
            c.arc(0, 0, 11, 0, Math.PI * 2);
            c.fill();
            c.stroke();

            // Lives or Castle HP counter plaque
            c.fillStyle = 'rgba(15, 23, 42, 0.94)';
            c.strokeStyle = state.map.isCastleDefense ? '#f472b6' : '#38bdf8';
            c.lineWidth = 2;
            if (state.map.isCastleDefense) {
              const hpRatio = Math.max(0, Math.min(1, state.lives / Math.max(1, state.maxLives)));
              c.beginPath();
              c.roundRect(-64, 20, 128, 30, 6);
              c.fill();
              c.stroke();
              c.fillStyle = '#1e293b';
              c.fillRect(-56, 39, 112, 6);
              c.fillStyle = hpRatio > 0.5 ? '#4ade80' : hpRatio > 0.25 ? '#facc15' : '#ef4444';
              c.fillRect(-56, 39, Math.round(112 * hpRatio), 6);
              c.fillStyle = '#fce7f3';
              c.font = 'bold 11px system-ui, sans-serif';
              c.textAlign = 'center';
              c.fillText(`🏰 ${state.lives.toLocaleString()}`, 0, 34);
            } else {
              c.beginPath();
              c.roundRect(-24, 24, 48, 21, 5);
              c.fill();
              c.stroke();
              c.fillStyle = '#fca5a5';
              c.font = 'bold 12px system-ui, sans-serif';
              c.textAlign = 'center';
              c.fillText(`♥ ${state.lives}`, 0, 39);
            }
            c.restore();
            return;
          }
          if (hasLocalCastle) {
            const sprite =
              this.assets.getSprite(castleKey) ?? this.assets.getSprite('castle');
            if (sprite && sprite.naturalWidth > 0 && sprite.naturalHeight > 0) {
              const drawH = state.map.theme === 'volcanic' ? 175 : 146;
              const drawW = Math.round(drawH * (sprite.naturalWidth / sprite.naturalHeight));
              const cx = Math.min(exit.x, state.map.width - drawW / 2 - 6);
              const baseY = exit.y + 26;

              c.save();
              // Soft sunlit ground contact shadow beneath the castle base
              c.fillStyle = 'rgba(46, 26, 10, 0.34)';
              c.beginPath();
              c.ellipse(cx, baseY - 3, drawW * 0.48, 12, 0, 0, Math.PI * 2);
              c.fill();

              c.imageSmoothingEnabled = true;
              c.imageSmoothingQuality = 'high';
              c.drawImage(sprite, cx - drawW / 2, baseY - drawH, drawW, drawH);

              // Lives counter gothic plaque beneath the gate
              c.fillStyle = 'rgba(18, 16, 20, 0.92)';
              c.strokeStyle = '#eab308';
              c.lineWidth = 2;
              c.beginPath();
              c.roundRect(cx - 24, baseY + 4, 48, 21, 5);
              c.fill();
              c.stroke();
              c.fillStyle = '#fca5a5';
              c.font = 'bold 12px system-ui, sans-serif';
              c.textAlign = 'center';
              c.fillText(`♥ ${state.lives}`, cx, baseY + 19);
              c.restore();
              return;
            }
          }
          drawFortress25D(c, exit.x, exit.y, state.lives, time);
        },
      });
    }

    // Built Towers (with rotating turrets, spring recoil & muzzle flash)
    for (const tower of state.towers) {
      const isSelected =
        state.selection.kind === 'tower' && state.selection.towerId === tower.id;
      const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
      const tAnim = this.anim.getTowerAnim(tower.id);

      queue.push({
        sortY: tower.position.y + 10,
        draw: (c) => {
          this.towerArt.drawTower(
            c,
            tower,
            tAnim,
            isSelected,
            time,
            stats.shortLabel,
            stats.accentColor,
          );

          // Tower Stun indicator when Iron Overlord slams nearby!
          if (tower.stunTimer > 0) {
            c.save();
            for (let i = 0; i < 3; i++) {
              const a = time * 6 + (i * Math.PI * 2) / 3;
              const sx = tower.position.x + Math.cos(a) * 18;
              const sy = tower.position.y - 36 + Math.sin(a) * 7;
              c.fillStyle = '#fde047';
              c.strokeStyle = '#92400e';
              c.lineWidth = 1.2;
              c.beginPath();
              c.arc(sx, sy, 3.6, 0, Math.PI * 2);
              c.fill();
              c.stroke();
            }
            c.font = 'bold 10px system-ui, sans-serif';
            c.textAlign = 'center';
            c.strokeStyle = 'rgba(0,0,0,0.9)';
            c.lineWidth = 2.8;
            c.strokeText('💫기절', tower.position.x, tower.position.y - 46);
            c.fillStyle = '#fef08a';
            c.fillText('💫기절', tower.position.x, tower.position.y - 46);
            c.restore();
          }
        },
      });
    }

    // Allied Soldiers, Paladins, Barbarians, Reinforcements & Sorcerer Rock Golem
    for (const soldier of state.soldiers) {
      if (!soldier.isAlive) continue;
      const sAnim = this.anim.getUnitAnim(soldier.id, soldier.position);
      const key: SpriteKey = soldier.isGolem ? 'unit_golem' : 'unit_soldier';
      queue.push({
        sortY: soldier.position.y + 11,
        draw: (c) => {
          let drawX = soldier.position.x + sAnim.lungeX;
          let topY = soldier.position.y + sAnim.lungeY - (soldier.isGolem ? 48 : 28);
          let bottomY = soldier.position.y + sAnim.lungeY + 14;

          if (soldier.isBarricade) {
            const auraR = soldier.auraRadius ?? 110;
            const pulse = 0.65 + Math.sin(time * 4.5) * 0.25;
            c.save();
            // Ally +20% armor aura ring
            const auraG = c.createRadialGradient(
              soldier.position.x,
              soldier.position.y,
              10,
              soldier.position.x,
              soldier.position.y,
              auraR,
            );
            auraG.addColorStop(0, `rgba(96, 165, 250, ${0.18 * pulse})`);
            auraG.addColorStop(1, 'rgba(96, 165, 250, 0)');
            c.fillStyle = auraG;
            c.beginPath();
            c.arc(soldier.position.x, soldier.position.y, auraR, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = `rgba(147, 197, 253, ${0.52 * pulse})`;
            c.lineWidth = 1.8;
            c.setLineDash([7, 5]);
            c.stroke();
            c.setLineDash([]);

            // Fortified stone & iron Guardian Barricade
            const bx = soldier.position.x;
            const by = soldier.position.y;
            c.fillStyle = 'rgba(15, 23, 42, 0.45)';
            c.beginPath();
            c.ellipse(bx, by + 11, 26, 9, 0, 0, Math.PI * 2);
            c.fill();

            c.fillStyle = '#475569';
            c.strokeStyle = '#0f172a';
            c.lineWidth = 2.4;
            c.beginPath();
            c.roundRect(bx - 22, by - 14, 44, 24, 5);
            c.fill();
            c.stroke();

            // Battlement merlons
            for (const mx of [-18, -5, 8]) {
              c.fillStyle = '#64748b';
              c.fillRect(bx + mx, by - 21, 10, 8);
              c.strokeRect(bx + mx, by - 21, 10, 8);
            }

            // Central steel shield crest
            c.fillStyle = '#2563eb';
            c.strokeStyle = '#e0f2fe';
            c.lineWidth = 1.8;
            c.beginPath();
            c.moveTo(bx, by - 10);
            c.lineTo(bx + 9, by - 6);
            c.lineTo(bx + 7, by + 5);
            c.lineTo(bx, by + 9);
            c.lineTo(bx - 7, by + 5);
            c.lineTo(bx - 9, by - 6);
            c.closePath();
            c.fill();
            c.stroke();
            c.restore();

            drawX = bx;
            topY = by - 24;
            bottomY = by + 14;
          } else if (soldier.heroCloneId) {
            const cloneHeroLike = {
              ...(state.hero ?? {}),
              configId: soldier.heroCloneId,
              level: soldier.heroCloneLevel ?? 1,
              xp: soldier.heroCloneXp ?? 0,
              xpToNext: soldier.heroCloneXpToNext ?? 45,
              position: { ...soldier.position },
              moveTarget: null,
              hp: soldier.hp,
              maxHp: soldier.maxHp,
              isAlive: true,
              respawnTimer: 0,
              attackCooldown: soldier.attackCooldown,
              outOfCombatTimer: soldier.outOfCombatTimer,
              skillCooldowns: [0, 0, 0] as [number, number, number],
              engagedEnemyIds: soldier.engagedEnemyId ? [soldier.engagedEnemyId] : [],
              targetEnemyId: soldier.engagedEnemyId,
              consecutiveTargetId: null,
              consecutiveHits: 0,
              passiveBuffTimer: 0,
              damageReductionTimer: 0,
              bladeDanceTimer: 0,
              terrakBonusDamage: 0,
              terrakBonusSkillPct: 0,
              terrakWallTimer: 0,
              compassCharge: 0,
              rewindUsedThisWave: false,
              rewindHistory: [],
              adaptiveResistType: null,
              equippedItemIds: [null, null, null, null] as [null, null, null, null],
            } as HeroInstance;
            const cloneImg =
              soldier.heroCloneId === 'baldur' && this.assets.getSource('hero_tank') === 'local'
                ? this.assets.getSprite('hero_tank')
                : soldier.heroCloneId === 'alchemist' && this.assets.getSource('hero_alchemist') === 'local'
                  ? this.assets.getSprite('hero_alchemist')
                  : null;
            const bounds = this.heroArt.drawHero(c, cloneHeroLike, sAnim, false, time, cloneImg);
            drawX = bounds.drawX;
            topY = bounds.topY;
            bottomY = bounds.bottomY;
          } else if (this.assets.getSource(key) === 'local') {
            const img = this.assets.getSprite(key);
            if (img) {
              const sz = soldier.isGolem ? 36 : 28;
              c.drawImage(img, soldier.position.x - sz / 2, soldier.position.y - sz / 2, sz, sz);
            }
          } else {
            const bounds = this.soldierArt.drawSoldier(c, soldier, sAnim, time);
            drawX = bounds.drawX;
            topY = bounds.topY;
            bottomY = bounds.bottomY;
          }

          if ((soldier.berserkerTimer ?? 0) > 0) {
            c.save();
            c.strokeStyle = 'rgba(239, 68, 68, 0.85)';
            c.lineWidth = 2.2;
            c.beginPath();
            c.ellipse(soldier.position.x, soldier.position.y + 8, 16, 7, 0, 0, Math.PI * 2);
            c.stroke();
            c.restore();
          }

          const hpBarColor = soldier.isBarricade
            ? '#38bdf8'
            : soldier.isGolem
              ? '#fb923c'
              : soldier.isPaladin
                ? '#facc15'
                : soldier.isBarbarian
                  ? '#f87171'
                  : soldier.isMagicStudent
                    ? '#a78bfa'
                    : soldier.isArcherUnit
                      ? '#4ade80'
                      : soldier.isTemporary
                        ? '#c084fc'
                        : '#60a5fa';
          this.drawHealthBar(
            drawX,
            topY - 6,
            soldier.heroCloneId
              ? 38
              : soldier.isBarricade
                ? 44
                : soldier.isGolem
                  ? 34
                  : 26,
            4,
            soldier.hp / soldier.maxHp,
            soldier.heroCloneId ? '#facc15' : hpBarColor,
          );
          if (soldier.heroCloneId && soldier.heroCloneName) {
            c.save();
            c.font = 'bold 10px system-ui, sans-serif';
            c.textAlign = 'center';
            c.strokeStyle = 'rgba(15, 23, 42, 0.9)';
            c.lineWidth = 3;
            const cloneTag = `Lv.${soldier.heroCloneLevel ?? 1} ${soldier.heroCloneName}`;
            c.strokeText(cloneTag, drawX, topY - 12);
            c.fillStyle = '#fef08a';
            c.fillText(cloneTag, drawX, topY - 12);
            c.restore();
          }

          if (soldier.isTemporary && soldier.remainingLifetime !== undefined && soldier.maxLifetime) {
            this.drawHealthBar(
              drawX,
              bottomY + 2,
              soldier.isBarricade ? 44 : 26,
              2.8,
              soldier.remainingLifetime / soldier.maxLifetime,
              soldier.isBarricade ? '#93c5fd' : '#c4b5fd',
            );
          }
        },
      });
    }

    // Ground Enemies
    for (const enemy of state.enemies) {
      if (enemy.isFlying) continue;
      queue.push({
        sortY: enemy.position.y + enemy.radius * 0.5,
        draw: () => this.drawSingleEnemy(enemy, time),
      });
    }

    // True 2.5D Painter's Algorithm Y-Sort! (Hero is drawn after flying enemies so Hero is always on top)
    queue.sort((a, b) => a.sortY - b.sortY);
    for (const item of queue) {
      item.draw(this.ctx);
    }
  }

  private drawFlyingEnemies(state: GameState): void {
    const flyers = state.enemies
      .filter((e) => e.isFlying)
      .sort((a, b) => a.position.y - b.position.y);
    for (const enemy of flyers) {
      this.drawSingleEnemy(enemy, state.elapsedTime);
    }
  }

  private drawProjectileGroundShadowsAndTelegraphs(state: GameState): void {
    const ctx = this.ctx;
    for (const p of state.projectiles) {
      if (p.kind === 'beam') continue;

      // Ground-projected shadow moving linearly from origin -> targetPos
      const gx = p.origin.x + (p.targetPos.x - p.origin.x) * p.progress;
      const gy = p.origin.y + (p.targetPos.y - p.origin.y) * p.progress + 10;
      const pPos = p.visualPosition ?? p.position;
      const altitude = Math.max(0, gy - pPos.y);
      const scale = Math.max(0.45, 1 - altitude / 150);

      ctx.save();
      ctx.fillStyle = 'rgba(14, 24, 8, 0.34)';
      ctx.beginPath();
      ctx.ellipse(
        gx,
        gy,
        (p.kind === 'shell' ? 8 : 5) * scale,
        (p.kind === 'shell' ? 4 : 2.4) * scale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // Red Danger Telegraph Ring at landing point for Artillery shells & heavy splash projectiles!
      if (p.kind === 'shell' && p.splashRadius > 0) {
        const pulse = 0.75 + Math.sin(state.elapsedTime * 20) * 0.25;
        ctx.beginPath();
        ctx.ellipse(
          p.targetPos.x,
          p.targetPos.y,
          p.splashRadius,
          p.splashRadius * 0.68,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = `rgba(239, 68, 68, ${0.1 * p.progress})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 * pulse})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Closing inner countdown ring indicating exact impact moment
        const closingR = Math.max(4, p.splashRadius * (1 - p.progress));
        ctx.beginPath();
        ctx.ellipse(
          p.targetPos.x,
          p.targetPos.y,
          closingR,
          closingR * 0.68,
          0,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawAnimatedRiverSparkles(state: GameState): void {
    const theme = state.map.theme ?? 'highland';
    if (
      theme === 'highland' ||
      theme === 'volcanic' ||
      theme === 'mechanic' ||
      theme === 'glacial' ||
      theme === 'necropolis' ||
      theme === 'desert' ||
      theme === 'abyssal' ||
      theme === 'sky'
    ) {
      return;
    }
    const ctx = this.ctx;
    for (const river of state.map.rivers) {
      if (river.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      river.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.setLineDash([16, 26]);
      ctx.lineDashOffset = -(state.elapsedTime * 34);
      ctx.strokeStyle = 'rgba(218, 255, 253, 0.56)';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    for (const bridge of state.map.bridges) {
      ctx.save();
      ctx.translate(bridge.position.x, bridge.position.y);
      ctx.rotate(bridge.angleRad);
      const halfL = bridge.length / 2;
      const halfW = bridge.width / 2;
      ctx.fillStyle = '#c4863c';
      ctx.fillRect(-halfL + 2, -halfW + 1, bridge.length - 4, bridge.width - 2);
      ctx.fillStyle = '#e2ab5c';
      ctx.fillRect(-halfL + 4, -halfW + 4, bridge.length - 8, bridge.width - 8);
      ctx.strokeStyle = '#5c3714';
      ctx.lineWidth = 1.6;
      for (let x = -halfL + 10; x < halfL - 2; x += 11) {
        ctx.beginPath();
        ctx.moveTo(x, -halfW + 3);
        ctx.lineTo(x, halfW - 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawDriftingClouds(state: GameState): void {
    void state;
    return;
    const ctx = this.ctx;
    const t = state.elapsedTime;

    // Soft translucent sunlit white clouds framing the island edges & corners (matching reference!)
    const mw = state.map.width;
    const clouds: Array<{
      baseX: number;
      baseY: number;
      scale: number;
      alpha: number;
    }> = [
      { baseX: 70, baseY: 295, scale: 1.05, alpha: 0.44 },
      { baseX: 520, baseY: 26, scale: 1.15, alpha: 0.48 },
      { baseX: mw - 65, baseY: 48, scale: 1.04, alpha: 0.4 },
      { baseX: mw - 95, baseY: 560, scale: 1.0, alpha: 0.38 },
      { baseX: 90, baseY: 745, scale: 1.1, alpha: 0.44 },
      { baseX: mw - 75, baseY: 745, scale: 1.05, alpha: 0.42 },
    ];

    ctx.save();
    for (const cl of clouds) {
      const cx = cl.baseX + Math.sin(t * 0.14 + cl.baseX * 0.01) * 34;
      const cy = cl.baseY + Math.cos(t * 0.16 + cl.baseY * 0.01) * 10;
      const s = cl.scale;
      const puffs: Array<[number, number, number]> = [
        [0, 0, 56 * s],
        [-42 * s, 10 * s, 40 * s],
        [44 * s, 8 * s, 42 * s],
        [-18 * s, -22 * s, 36 * s],
        [24 * s, -18 * s, 34 * s],
      ];
      for (const [ox, oy, r] of puffs) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 4, cx + ox, cy + oy, r);
        g.addColorStop(0, `rgba(255, 255, 255, ${cl.alpha})`);
        g.addColorStop(0.55, `rgba(248, 252, 255, ${cl.alpha * 0.58})`);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawPathFlowArrows(state: GameState): void {
    const ctx = this.ctx;
    const drawnSegs = new Set<string>();
    for (const path of state.map.paths) {
      for (let i = 0; i < path.waypoints.length - 1; i++) {
        const a = path.waypoints[i];
        const b = path.waypoints[i + 1];
        const key = `${a.x},${a.y}->${b.x},${b.y}`;
        if (drawnSegs.has(key)) continue;
        drawnSegs.add(key);

        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(angle);
        ctx.strokeStyle = 'rgba(92, 54, 18, 0.45)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5, -5.5);
        ctx.lineTo(4, 0);
        ctx.lineTo(-5, 5.5);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawPortalLabels(state: GameState): void {
    const ctx = this.ctx;
    for (const portal of state.map.spawnPortals) {
      const { x, y } = portal.position;
      ctx.save();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(24, 20, 16, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(portal.name, x + 20, y - 28);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(portal.name, x + 20, y - 28);
      ctx.restore();
    }
  }

  private drawBuildNodes(state: GameState): void {
    const theme = state.map.theme ?? 'highland';
    const isIllustratedMap =
      theme === 'highland' ||
      theme === 'mechanic' ||
      theme === 'volcanic' ||
      theme === 'glacial' ||
      theme === 'necropolis' ||
      theme === 'desert' ||
      theme === 'abyssal' ||
      theme === 'sky' ||
      theme === 'sakura';
    const occupiedNodeIds = new Set(state.towers.map((t) => t.nodeId));
    for (const node of state.map.buildNodes) {
      if (occupiedNodeIds.has(node.id)) continue;
      const isSelected =
        state.selection.kind === 'node' && state.selection.nodeId === node.id;
      const isHovered = state.hoveredNodeId === node.id;
      if (isIllustratedMap) {
        if (!isSelected && !isHovered) continue;
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(node.position.x, node.position.y);
        ctx.beginPath();
        ctx.ellipse(0, 4, 24, 15, 0, 0, Math.PI * 2);
        ctx.fillStyle = isSelected
          ? 'rgba(250, 204, 21, 0.24)'
          : 'rgba(255, 255, 255, 0.16)';
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#facc15' : 'rgba(250, 204, 21, 0.8)';
        ctx.lineWidth = isSelected ? 2.8 : 2.0;
        ctx.stroke();
        ctx.restore();
        continue;
      }
      drawCartoonBuildPlot(
        this.ctx,
        node.position.x,
        node.position.y,
        node.label,
        isSelected,
        isHovered,
        state.elapsedTime,
      );
    }
  }

  private drawSelectionRanges(state: GameState): void {
    const ctx = this.ctx;

    if (state.selection.kind === 'enemy') {
      const selectedEnemyId = state.selection.enemyId;
      const enemy = state.enemies.find((e) => e.id === selectedEnemyId && e.hp > 0);
      if (enemy) {
        const ringR = Math.max(18, enemy.radius + 7);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(enemy.position.x, enemy.position.y + 5, ringR, ringR * 0.56, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawRallyPreview(state: GameState): void {
    if (state.interactionMode.type !== 'set_rally' || !state.hoveredWorldPos) return;
    const rallyTowerId = state.interactionMode.towerId;
    const tower = state.towers.find((t) => t.id === rallyTowerId);
    if (!tower) return;

    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const rallyRange = stats.rallyRange ?? stats.range;
    const resolved = this.pathSystem.resolveRallyPoint(
      tower.position,
      rallyRange,
      state.hoveredWorldPos,
    );

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(resolved.point.x, resolved.point.y, 16, 16 * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = resolved.valid
      ? 'rgba(34, 197, 94, 0.35)'
      : 'rgba(239, 68, 68, 0.35)';
    ctx.fill();
    ctx.strokeStyle = resolved.valid ? '#15803d' : '#dc2626';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    const label = resolved.valid ? '집결지 지정' : '범위 초과';
    ctx.strokeText(label, resolved.point.x, resolved.point.y - 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, resolved.point.x, resolved.point.y - 22);
    ctx.restore();
  }

  private drawConsumablePreview(state: GameState): void {
    if (state.interactionMode.type !== 'use_consumable' || !state.hoveredWorldPos) return;
    const slot = state.inventory.quickSlots[state.interactionMode.slotIndex];
    if (!slot || !slot.itemId) return;
    const cfg = CONSUMABLE_MAP[slot.itemId];
    const radius = cfg.radius ?? 100;
    let pos = state.hoveredWorldPos;
    if (slot.itemId === 'guardian_barricade') {
      const proj = this.pathSystem.projectToNearestPath(pos);
      if (proj.distanceFromQuery <= 75) {
        pos = proj.point;
      }
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, radius, radius * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle =
      slot.itemId === 'frost_bomb'
        ? 'rgba(56, 189, 248, 0.28)'
        : slot.itemId === 'thunder_scroll'
          ? 'rgba(250, 204, 21, 0.24)'
          : slot.itemId === 'guardian_barricade'
            ? 'rgba(96, 165, 250, 0.24)'
            : slot.itemId === 'corrosive_poison'
              ? 'rgba(132, 204, 22, 0.26)'
              : slot.itemId === 'gravity_singularity'
                ? 'rgba(139, 92, 246, 0.28)'
                : slot.itemId === 'gale_scroll'
                  ? 'rgba(45, 212, 191, 0.26)'
                  : 'rgba(251, 146, 60, 0.26)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = cfg.color;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    const txt = `${cfg.icon} ${cfg.name} 사용`;
    ctx.strokeText(txt, pos.x, pos.y - radius * 0.62 - 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, pos.x, pos.y - radius * 0.62 - 8);
    ctx.restore();
  }

  private drawSkillPreview(state: GameState): void {
    if (
      state.interactionMode.type !== 'cast_skill' ||
      !state.hoveredWorldPos ||
      !state.hero ||
      !state.hero.isAlive
    ) {
      return;
    }

    const hero = state.hero;
    const cfg = HERO_MAP[hero.configId];
    const skill = cfg.skills[state.interactionMode.skillSlot - 1];
    const cursor = state.hoveredWorldPos;
    const ctx = this.ctx;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(hero.position.x, hero.position.y, skill.range, skill.range * 0.62, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    const dx = cursor.x - hero.position.x;
    const dy = cursor.y - hero.position.y;
    const d = Math.hypot(dx, dy) || 1;
    const clampedTarget: Vec2 =
      d <= skill.range
        ? { ...cursor }
        : {
            x: hero.position.x + (dx / d) * skill.range,
            y: hero.position.y + (dy / d) * skill.range,
          };

    if (skill.targetMode === 'direction') {
      const endPos: Vec2 = {
        x: hero.position.x + (dx / d) * skill.range,
        y: hero.position.y + (dy / d) * skill.range,
      };
      ctx.beginPath();
      ctx.moveTo(hero.position.x, hero.position.y);
      ctx.lineTo(endPos.x, endPos.y);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.65)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (skill.id === 'gale_slash') {
      ctx.beginPath();
      ctx.moveTo(hero.position.x, hero.position.y);
      ctx.lineTo(clampedTarget.x, clampedTarget.y);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
      ctx.lineWidth = (skill.radius ?? 52) * 1.4;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(clampedTarget.x, clampedTarget.y, 16, 16 * 0.62, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (skill.id === 'bramble_wall') {
      const wallLen = skill.values?.wallLength ?? 124;
      const wallThick = skill.values?.wallThickness ?? 36;
      const ang = Math.atan2(dy, dx) + Math.PI / 2;
      ctx.save();
      ctx.translate(clampedTarget.x, clampedTarget.y);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.roundRect(-wallLen * 0.5, -wallThick * 0.5, wallLen, wallThick, 12);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      const r = skill.radius ?? 90;
      ctx.beginPath();
      ctx.ellipse(clampedTarget.x, clampedTarget.y, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle =
        skill.id === 'meteor_strike'
          ? 'rgba(239, 68, 68, 0.28)'
          : skill.id === 'carnivorous_bloom'
            ? 'rgba(217, 70, 239, 0.22)'
            : skill.id === 'razor_leaf_storm'
              ? 'rgba(34, 197, 94, 0.24)'
              : 'rgba(249, 115, 22, 0.22)';
      ctx.fill();
      ctx.strokeStyle =
        skill.id === 'meteor_strike'
          ? '#ef4444'
          : skill.id === 'carnivorous_bloom'
            ? '#e879f9'
            : skill.id === 'razor_leaf_storm'
              ? '#4ade80'
              : cfg.accentColor;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText(`⚡ ${skill.name}`, clampedTarget.x, clampedTarget.y - 20);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`⚡ ${skill.name}`, clampedTarget.x, clampedTarget.y - 20);
    ctx.restore();
  }

  private drawZones(state: GameState): void {
    const ctx = this.ctx;
    for (const zone of state.zones) {
      ctx.save();
      const ratio = Math.max(0, zone.remaining / zone.duration);

      if (zone.kind === 'hellgate_zone') {
        ctx.globalAlpha = 0.55 * Math.min(1, ratio * 3);
        const hg = ctx.createRadialGradient(
          zone.position.x,
          zone.position.y,
          10,
          zone.position.x,
          zone.position.y,
          zone.radius,
        );
        hg.addColorStop(0, 'rgba(24, 10, 46, 0.95)');
        hg.addColorStop(0.55, 'rgba(147, 51, 234, 0.65)');
        hg.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.ellipse(zone.position.x, zone.position.y, zone.radius, zone.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (zone.kind === 'terrak_wall_zone') {
        const fade = Math.min(1, ratio * 3);
        const pulse = 0.78 + Math.sin(state.elapsedTime * 4.5) * 0.22;
        const emerge = Math.min(1, (zone.duration - zone.remaining) / 0.22);
        const wallImg = this.terrakWallImg;
        ctx.globalAlpha = 0.94 * fade;
        // Perspective-tilted amethyst rune ground seal
        ctx.save();
        ctx.translate(zone.position.x, zone.position.y);
        ctx.scale(1, 0.62);
        const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, zone.radius);
        sg.addColorStop(0, `rgba(232, 121, 249, ${0.38 * pulse})`);
        sg.addColorStop(0.65, `rgba(168, 85, 247, ${0.22 * pulse})`);
        sg.addColorStop(1, 'rgba(126, 34, 206, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, zone.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (wallImg.complete && wallImg.naturalWidth > 0) {
          const drawW = 112 * (0.72 + 0.28 * emerge);
          const drawH = drawW * (wallImg.naturalHeight / wallImg.naturalWidth);
          // Ground contact shadow ellipse
          ctx.fillStyle = 'rgba(10, 8, 16, 0.56)';
          ctx.beginPath();
          ctx.ellipse(zone.position.x, zone.position.y + 8, 52 * (0.72 + 0.28 * emerge), 16, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(
            wallImg,
            zone.position.x - drawW * 0.5,
            zone.position.y + 12 - drawH,
            drawW,
            drawH,
          );

          // Rising amethyst shards around the wall
          for (let sh = 0; sh < 5; sh++) {
            const sp = (state.elapsedTime * 0.85 + sh * 0.2) % 1;
            const sx = zone.position.x + Math.sin(state.elapsedTime * 2.0 + sh * 2.1) * 38;
            const sy = zone.position.y + 6 - sp * (drawH + 10);
            ctx.fillStyle = sh % 2 === 0
              ? `rgba(245, 208, 254, ${(0.82 * Math.sin(sp * Math.PI)).toFixed(3)})`
              : `rgba(192, 132, 252, ${(0.76 * Math.sin(sp * Math.PI)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 2.2 + (sh % 2), 0, Math.PI * 2);
            ctx.fill();
          }

          // Barrier arc
          ctx.strokeStyle = `rgba(216, 180, 254, ${0.48 * pulse})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(zone.position.x, zone.position.y - drawH * 0.34, 56, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        } else {
          // Imposing crystal stone bastion pillars blocking the road (fallback while image loads)
          const pillarOffsets = [-34, -17, 0, 17, 34];
          for (let pi = 0; pi < pillarOffsets.length; pi++) {
            const px = zone.position.x + pillarOffsets[pi] * 0.35;
            const py = zone.position.y + pillarOffsets[pi] * 0.95;
            const h = pi === 2 ? 42 : pi === 1 || pi === 3 ? 34 : 26;
            ctx.fillStyle = '#4c1d95';
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(px - 8, py + 6);
            ctx.lineTo(px - 6, py - h * 0.72);
            ctx.lineTo(px, py - h);
            ctx.lineTo(px + 6, py - h * 0.72);
            ctx.lineTo(px + 8, py + 6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = `rgba(216, 180, 254, ${(0.55 * pulse).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py - h * 0.5, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (zone.kind === 'nuke_zone') {
        // 60s Radioactive Fallout Zone (range 1000)
        const fade = Math.min(1, ratio * 4);
        ctx.globalAlpha = 0.22 * fade;
        const rg = ctx.createRadialGradient(
          zone.position.x,
          zone.position.y,
          15,
          zone.position.x,
          zone.position.y,
          zone.radius,
        );
        rg.addColorStop(0, 'rgba(190, 242, 100, 0.55)');
        rg.addColorStop(0.55, 'rgba(132, 204, 22, 0.22)');
        rg.addColorStop(1, 'rgba(132, 204, 22, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(zone.position.x, zone.position.y, zone.radius, zone.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (zone.kind === 'bramble_wall' && zone.wallStart && zone.wallEnd) {
        // Tall Upright 2.5D Arcane Ironwood Briar Barricade (Rises 36-48px vertically regardless of wall angle!)
        const sx = zone.wallStart.x;
        const sy = zone.wallStart.y;
        const ex = zone.wallEnd.x;
        const ey = zone.wallEnd.y;
        const cx = (sx + ex) * 0.5;
        const cy = (sy + ey) * 0.5;
        const dx = ex - sx;
        const dy = ey - sy;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const ang = Math.atan2(dy, dx);
        const halfT = zone.wallHalfThickness ?? 18;
        const elapsed = Math.max(0, zone.duration - zone.remaining);
        const tNow = state.elapsedTime;
        const wither = zone.remaining < 0.55 ? Math.max(0, zone.remaining / 0.55) : 1;

        const easeOutBack = (v: number): number => {
          const c = Math.max(0, Math.min(1, v));
          const c1 = 1.70158;
          const c3 = c1 + 1;
          return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
        };

        ctx.globalAlpha = Math.min(1, wither * 1.15);
        const wallGrow = Math.min(1, elapsed / 0.32);

        // 1. Ground Shadow Trench & Ignis Arcane Violet-Cyan Mana Fissure along wall base
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(10, 12, 18, 0.56)';
        ctx.beginPath();
        ctx.ellipse(0, 4, len * 0.54 * wallGrow, halfT * 0.95, 0, 0, Math.PI * 2);
        ctx.fill();

        const seamPulse = (0.45 + Math.sin(tNow * 4.5) * 0.2) * ratio;
        ctx.strokeStyle = `rgba(168, 85, 247, ${seamPulse * 0.62})`;
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.48 * wallGrow, 0);
        for (let s = 1; s <= 10; s++) {
          const fx = -len * 0.48 * wallGrow + (s / 10) * len * 0.96 * wallGrow;
          const fy = Math.sin(s * 2.3 + tNow * 1.5) * 3.2;
          ctx.lineTo(fx, fy);
        }
        ctx.stroke();
        ctx.strokeStyle = `rgba(56, 189, 248, ${seamPulse * 0.5})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        const brambleImg = this.ignisBrambleWallImg;
        if (brambleImg.complete && brambleImg.naturalWidth > 0) {
          const uprightAng = Math.abs(ang) > Math.PI * 0.5 ? ang + Math.PI : ang;
          const emergeY = Math.min(1, easeOutBack(wallGrow));
          const drawW = Math.max(len * 1.12, 112) * wallGrow;
          const drawH =
            drawW * (brambleImg.naturalHeight / brambleImg.naturalWidth) * (0.38 + 0.62 * emergeY);

          ctx.save();
          ctx.translate(cx, cy + 4);
          ctx.rotate(uprightAng);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(brambleImg, -drawW * 0.5, -drawH + 14, drawW, drawH);
          ctx.restore();

          // Rising arcane-violet & emerald thorn motes above the bramble wall
          for (let m = 0; m < 6; m++) {
            const mp = (tNow * 0.9 + m * 0.17) % 1;
            const along = ((m + 0.5) / 6 - 0.5) * len * 0.82;
            const mx = cx + ux * along + Math.sin(tNow * 2.2 + m) * 5;
            const my = cy + uy * along - 12 - mp * 34;
            ctx.fillStyle = m % 2 === 0 ? '#c084fc' : '#5eead4';
            ctx.globalAlpha = Math.sin(mp * Math.PI) * 0.78 * wither;
            ctx.beginPath();
            ctx.arc(mx, my, 2.0 + (m % 2), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        // Helper: sample world ground point along wall (-0.5..+0.5)
        const wallPt = (frac: number, hAbove = 0, perpOff = 0): { x: number; y: number } => {
          const along = (frac - 0.5) * len * wallGrow;
          const px = -uy;
          const py = ux;
          return {
            x: cx + ux * along + px * perpOff,
            y: cy + uy * along + py * perpOff * 0.65 - hAbove,
          };
        };

        // Helper: draw an upright 2.5D curved thorny ironwood stake rising vertically (-Y)
        const drawUprightStake = (
          bx: number,
          by: number,
          stakeH: number,
          baseW: number,
          leanX: number,
          colDark: string,
          colMid: string,
          colTip: string,
        ) => {
          if (stakeH <= 2) return;
          ctx.beginPath();
          ctx.moveTo(bx - baseW, by + 2);
          ctx.quadraticCurveTo(bx - baseW * 0.55 + leanX * 0.45, by - stakeH * 0.52, bx + leanX, by - stakeH);
          ctx.quadraticCurveTo(bx + baseW * 0.55 + leanX * 0.45, by - stakeH * 0.48, bx + baseW, by + 2);
          ctx.closePath();

          const g = ctx.createLinearGradient(bx, by, bx + leanX, by - stakeH);
          g.addColorStop(0, colDark);
          g.addColorStop(0.62, colMid);
          g.addColorStop(1, colTip);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = '#0c1018';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Subtle bark highlight ridge
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(bx - baseW * 0.25, by - 2);
          ctx.quadraticCurveTo(bx + leanX * 0.35, by - stakeH * 0.5, bx + leanX * 0.85, by - stakeH * 0.84);
          ctx.stroke();
        };

        // 2. Back Palisade Row: Tall Upright Ironwood Briar Stakes (36..48px tall!)
        const backCount = 13;
        for (let i = 0; i <= backCount; i++) {
          const frac = i / backCount;
          const centerDist = Math.abs(frac - 0.5) * 2;
          const nodeGrow = easeOutBack((elapsed - centerDist * 0.14) / 0.26) * wither;
          if (nodeGrow <= 0.04) continue;
          const pt = wallPt(frac, 0, -5);
          const sway = Math.sin(tNow * 3.6 + i * 1.1) * 2.2;
          const h = (36 + (i % 3) * 6 + ((i + 1) % 2) * 3) * nodeGrow;
          const lean = ((i % 2 === 0 ? -1 : 1) * 5.5 + sway) * nodeGrow;
          drawUprightStake(pt.x, pt.y, h, 4.4 * nodeGrow, lean, '#14110f', '#2d2018', i % 2 === 0 ? '#5eead4' : '#c084fc');
        }

        // 3. Three Vertical Tiers of Braided Horizontal Ironwood Trunks (h = 10, 21, 32px above ground!)
        const drawElevatedTier = (
          baseH: number,
          waveAmp: number,
          phase: number,
          thick: number,
          outerCol: string,
          innerCol: string,
          highlightCol: string,
        ) => {
          const segs = 22;
          const traceTier = () => {
            ctx.beginPath();
            for (let i = 0; i <= segs; i++) {
              const frac = i / segs;
              const centerDist = Math.abs(frac - 0.5) * 2;
              const g = Math.min(1, Math.max(0, (elapsed - centerDist * 0.12) / 0.24)) * wither;
              const h = (baseH + Math.sin(frac * Math.PI * 3.5 + phase) * waveAmp + Math.sin(tNow * 3.4 + frac * 7 + phase) * 1.4) * g;
              const p = wallPt(frac, h, Math.sin(frac * Math.PI * 2 + phase) * 2.5);
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            }
          };
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          traceTier();
          ctx.strokeStyle = outerCol;
          ctx.lineWidth = thick + 3.2;
          ctx.stroke();

          traceTier();
          ctx.strokeStyle = innerCol;
          ctx.lineWidth = thick;
          ctx.stroke();

          traceTier();
          ctx.strokeStyle = highlightCol;
          ctx.lineWidth = Math.max(1.3, thick * 0.3);
          ctx.stroke();
        };

        drawElevatedTier(10, 3.5, 0.0, 7.8, '#0f1116', '#3b281c', '#64748b');
        drawElevatedTier(21, 4.2, 2.1, 6.8, '#091512', '#134e4a', '#2dd4bf');
        drawElevatedTier(32, 3.5, 4.2, 5.6, '#0f1116', '#443022', '#94a3b8');

        // Ignis Arcane Rune Sigils pulsing on the upright wall face (at mid-height ~20px)
        const arcaneRunes = ['ᛟ', '◈', 'ᛉ', '✦', 'ᛟ'];
        ctx.save();
        ctx.font = 'bold 12px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let ri = 0; ri < 5; ri++) {
          const frac = 0.16 + ri * 0.17;
          const pt = wallPt(frac, 20 * wither + Math.sin(ri * 1.9 + tNow * 2.2) * 2.0, 2);
          const rGlow = (0.52 + Math.sin(tNow * 4.5 + ri * 1.3) * 0.32) * ratio;
          ctx.fillStyle = ri % 2 === 0 ? `rgba(192, 132, 252, ${rGlow})` : `rgba(125, 211, 252, ${rGlow})`;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.lineWidth = 2.4;
          ctx.strokeText(arcaneRunes[ri], pt.x, pt.y);
          ctx.fillText(arcaneRunes[ri], pt.x, pt.y);
        }
        ctx.restore();

        // 4. Front Palisade Row: Sculpted Shorter Front Thorns, Shaded Forest-Teal Leaves & Nightshade Buds
        const frontCount = 12;
        for (let i = 0; i <= frontCount; i++) {
          const frac = i / frontCount;
          const centerDist = Math.abs(frac - 0.5) * 2;
          const nodeGrow = easeOutBack((elapsed - centerDist * 0.16) / 0.28) * wither;
          if (nodeGrow <= 0.04) continue;

          const basePt = wallPt(frac, 0, 5);
          const sway = Math.sin(tNow * 4.2 + i * 1.25) * 1.8;
          const fh = (24 + (i % 3) * 5) * nodeGrow;
          const fLean = ((i % 2 === 0 ? 1 : -1) * 6.5 + sway) * nodeGrow;
          drawUprightStake(basePt.x, basePt.y, fh, 3.8 * nodeGrow, fLean, '#1c1917', '#443022', '#a7f3d0');

          // Side-jutting forward/backward thorns along the lower-mid wall face
          for (const dir of [-1, 1]) {
            const thornPt = wallPt(frac, (12 + (i % 2) * 8) * nodeGrow, dir * 4);
            const tLen = (11 + (i % 3) * 2.5) * nodeGrow;
            ctx.save();
            ctx.translate(thornPt.x, thornPt.y);
            ctx.rotate(dir * 0.75 + (i % 2 === 0 ? -0.2 : 0.2));
            ctx.beginPath();
            ctx.moveTo(-2.6 * nodeGrow, 0);
            ctx.quadraticCurveTo(0, -tLen * 0.6, dir * 3, -tLen);
            ctx.quadraticCurveTo(2.4 * nodeGrow, -tLen * 0.4, 2.6 * nodeGrow, 0);
            ctx.closePath();
            ctx.fillStyle = i % 2 === 0 ? '#115e59' : '#3b281c';
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
          }

          // Muted dark-emerald & deep-teal shaded leaves clustered along the wall crest
          for (let lf = 0; lf < 2; lf++) {
            const crestPt = wallPt(frac, (20 + lf * 11) * nodeGrow, lf === 0 ? 3 : -2);
            const lfAng = (lf === 0 ? -0.65 : 0.55) + ((i % 3) - 1) * 0.25 + Math.sin(tNow * 3.8 + i + lf) * 0.1;
            const lfLen = (10 + (i % 3) * 2.2) * nodeGrow;
            const lfWid = (3.8 + (lf % 2) * 0.7) * nodeGrow;
            ctx.save();
            ctx.translate(crestPt.x, crestPt.y);
            ctx.rotate(lfAng);
            ctx.beginPath();
            ctx.moveTo(-lfLen * 0.3, 0);
            ctx.quadraticCurveTo(lfLen * 0.18, -lfWid, lfLen * 0.85, 0);
            ctx.quadraticCurveTo(lfLen * 0.18, lfWid, -lfLen * 0.3, 0);
            ctx.closePath();
            ctx.fillStyle = lf === 0 ? '#064e3b' : '#0f766e';
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-lfLen * 0.28, 0);
            ctx.quadraticCurveTo(lfLen * 0.18, -lfWid * 0.85, lfLen * 0.82, 0);
            ctx.closePath();
            ctx.fillStyle = lf === 0 ? '#10b981' : '#34d399';
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-lfLen * 0.3, 0);
            ctx.quadraticCurveTo(lfLen * 0.18, -lfWid, lfLen * 0.85, 0);
            ctx.quadraticCurveTo(lfLen * 0.18, lfWid, -lfLen * 0.3, 0);
            ctx.closePath();
            ctx.strokeStyle = '#052e16';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
          }

          // Deep-violet arcane nightshade buds along the upper briar crest
          if (i % 3 === 1) {
            const budPt = wallPt(frac, 30 * nodeGrow, 2);
            const budR = 3.8 * nodeGrow;
            ctx.fillStyle = '#7e22ce';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(budPt.x, budPt.y, budR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#e9d5ff';
            ctx.beginPath();
            ctx.arc(budPt.x - 0.6, budPt.y - 0.6, budR * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 5. Rising Arcane-Teal & Violet Motes Drifting Above the Wall Crest
        for (let sp = 0; sp < 8; sp++) {
          const spCycle = (tNow * 1.1 + sp * 0.19) % 1;
          const spPt = wallPt(0.08 + (sp / 7) * 0.84, 34 * wither + spCycle * 22, 0);
          ctx.globalAlpha = Math.sin(spCycle * Math.PI) * 0.78 * wither;
          ctx.fillStyle = sp % 2 === 0 ? '#c084fc' : '#5eead4';
          ctx.beginPath();
          ctx.arc(spPt.x + Math.sin(tNow * 2.8 + sp) * 4, spPt.y, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.restore();
        continue;
      }

      if (zone.kind === 'carnivorous_bloom') {
        // 2.5D Arcane-Botanical Carnivorous Bloom (Ignis Slate-Violet Magic + Deep Forest Flora)
        const elapsed = Math.max(0, zone.duration - zone.remaining);
        const snapTime = zone.bloomSnapTime ?? 1.25;
        const isSnapped = elapsed >= snapTime;
        const postSnap = isSnapped ? elapsed - snapTime : 0;
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const wilt = zone.remaining < 0.5 ? Math.max(0, zone.remaining / 0.5) : 1;

        const easeOutBack = (v: number): number => {
          const c = Math.max(0, Math.min(1, v));
          const c1 = 1.70158;
          const c3 = c1 + 1;
          return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
        };
        const bloomGrow = easeOutBack(elapsed / 0.34) * wilt;

        // 1. 2.5D Perspective Ground Arcane Miasma & Ignis Slate-Violet Summon Sigil (0.56 Y-foreshortening!)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.56);

        const auraGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, r);
        if (isSnapped) {
          auraGrad.addColorStop(0, `rgba(147, 51, 234, ${0.42 * wilt})`);
          auraGrad.addColorStop(0.52, `rgba(88, 28, 135, ${0.22 * wilt})`);
          auraGrad.addColorStop(1, 'rgba(30, 27, 75, 0)');
        } else {
          auraGrad.addColorStop(0, `rgba(168, 85, 247, ${0.34 * wilt})`);
          auraGrad.addColorStop(0.48, `rgba(13, 148, 136, ${0.22 * wilt})`);
          auraGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        }
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2. Phase 1: 2.5D Foreshortened Arcane-Nectar Suction Streams Pulling Prey Inward!
        if (!isSnapped) {
          for (let s = 0; s < 6; s++) {
            const baseAng = (s / 6) * Math.PI * 2 + tNow * 1.1;
            const streamPhase = (tNow * 1.35 + s * 0.17) % 1;
            const rOuter = r * (0.94 - streamPhase * 0.34);
            const rMid = r * (0.6 - streamPhase * 0.24);
            const rInner = Math.max(18, r * (0.26 - streamPhase * 0.14));
            const alpha = Math.sin(streamPhase * Math.PI) * 0.72 * wilt;
            ctx.strokeStyle = s % 2 === 0 ? `rgba(192, 132, 252, ${alpha})` : `rgba(94, 234, 212, ${alpha})`;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(baseAng) * rOuter, cy + Math.sin(baseAng) * rOuter * 0.56);
            ctx.quadraticCurveTo(
              cx + Math.cos(baseAng + 0.55) * rMid,
              cy + Math.sin(baseAng + 0.55) * rMid * 0.56,
              cx + Math.cos(baseAng + 1.05) * rInner,
              cy + Math.sin(baseAng + 1.05) * rInner * 0.56,
            );
            ctx.stroke();
          }

          for (let p = 0; p < 16; p++) {
            const pCycle = (tNow * 1.45 + p * 0.13) % 1;
            const pR = r * (0.92 - pCycle * 0.78);
            const pAng = p * 2.1 + pCycle * 1.9 + tNow * 0.6;
            const px = cx + Math.cos(pAng) * pR;
            const py = cy + Math.sin(pAng) * pR * 0.56 - (1 - pCycle) * 4;
            ctx.fillStyle = p % 2 === 0 ? '#e9d5ff' : '#99f6e4';
            ctx.globalAlpha = Math.sin(pCycle * Math.PI) * 0.85 * wilt;
            ctx.beginPath();
            ctx.arc(px, py, 2.2 + (1 - pCycle) * 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        const bloomImg = isSnapped ? this.ignisBloomClosedImg : this.ignisBloomOpenImg;
        if (bloomImg.complete && bloomImg.naturalWidth > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, wilt * 1.15);
          // Ground contact shadow ellipse
          ctx.fillStyle = 'rgba(10, 8, 16, 0.56)';
          ctx.beginPath();
          ctx.ellipse(cx, cy + 12, 54 * bloomGrow, 20 * bloomGrow, 0, 0, Math.PI * 2);
          ctx.fill();

          let sx = 1;
          let sy = 1;
          if (!isSnapped) {
            const breath = Math.sin(tNow * 5.2) * 0.038;
            sx = 1 + breath;
            sy = 1 - breath * 0.8;
          } else if (postSnap < 0.28) {
            const chomp = Math.sin((postSnap / 0.28) * Math.PI);
            sx = 1 + chomp * 0.22;
            sy = 1 - chomp * 0.18;
          } else {
            const chew = Math.sin(postSnap * 12) * 0.035;
            sx = 1 + chew;
            sy = 1 - chew;
          }

          const drawW = 132 * Math.max(0.2, bloomGrow) * sx;
          const drawH = 132 * Math.max(0.2, bloomGrow) * sy;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(bloomImg, cx - drawW * 0.5, cy + 20 - drawH, drawW, drawH);

          // Rising arcane-teal & violet digestion spores
          for (let sp = 0; sp < 8; sp++) {
            const spCycle = (tNow * 1.25 + sp * 0.19) % 1;
            const spAng = sp * 1.7 + tNow * 1.1;
            const spR = 16 + (sp % 4) * 10;
            const px = cx + Math.cos(spAng) * spR;
            const py = cy - 12 + Math.sin(spAng) * spR * 0.45 - spCycle * 48;
            ctx.fillStyle = sp % 2 === 0 ? '#5eead4' : '#c084fc';
            ctx.globalAlpha = Math.sin(spCycle * Math.PI) * 0.82 * wilt;
            ctx.beginPath();
            ctx.arc(px, py, 2.2 + (sp % 2), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          ctx.restore();
          continue;
        }

        // 3. 8 Writhing Ironwood & Arcane-Teal Ground Tendril-Vines Coiling Outward (2.5D Foreshortened!)
        ctx.save();
        ctx.translate(cx, cy);
        for (let v = 0; v < 8; v++) {
          const vAng = (v / 8) * Math.PI * 2 + 0.18;
          const reach = isSnapped
            ? r * (0.52 + Math.sin(tNow * 7 + v) * 0.04) * wilt
            : r * (0.78 + Math.sin(tNow * 5 + v * 1.4) * 0.07) * Math.min(1, bloomGrow);
          const wiggle = Math.sin(tNow * 6.2 + v * 1.9) * (isSnapped ? 7 : 13);
          ctx.save();
          ctx.scale(1, 0.58);
          ctx.rotate(vAng);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(22, 0);
          ctx.bezierCurveTo(reach * 0.36, wiggle, reach * 0.68, -wiggle * 0.85, reach, wiggle * 0.45);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 6.4;
          ctx.stroke();
          ctx.strokeStyle = v % 2 === 0 ? '#115e59' : '#064e3b';
          ctx.lineWidth = 3.6;
          ctx.stroke();
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          ctx.fillStyle = isSnapped ? '#c084fc' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(reach, wiggle * 0.45, 2.8 * wilt, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Ground shadow under giant plant body
        ctx.fillStyle = 'rgba(10, 12, 18, 0.54)';
        ctx.beginPath();
        ctx.ellipse(0, 11, 74 * bloomGrow, 40 * bloomGrow, 0, 0, Math.PI * 2);
        ctx.fill();

        // 4. 8 Sculpted Dark-Emerald Calyx Leaves Anchoring the Maw (enlarged ~1.55x!)
        ctx.scale(bloomGrow * 1.55, bloomGrow * 1.24);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.12;
          const flex = Math.sin(tNow * 4.5 + i * 0.9) * 0.06;
          ctx.save();
          ctx.rotate(a + flex);
          ctx.beginPath();
          ctx.moveTo(4, 0);
          ctx.quadraticCurveTo(26, -17, 54, 0);
          ctx.quadraticCurveTo(26, 17, 4, 0);
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0 ? '#064e3b' : '#0f3d33';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.quadraticCurveTo(26, -15, 51, 0);
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0 ? '#0f766e' : '#059669';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(4, 0);
          ctx.quadraticCurveTo(26, -17, 54, 0);
          ctx.quadraticCurveTo(26, 17, 4, 0);
          ctx.closePath();
          ctx.strokeStyle = '#090d14';
          ctx.lineWidth = 2.0;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(167, 243, 208, 0.68)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(44, 0);
          ctx.stroke();
          ctx.restore();
        }

        if (!isSnapped) {
          // PHASE 1: WIDE-OPEN ARCANE-AMETHYST CARNIVOROUS MAW (Deep Plum-Violet Petals + Ivory Fangs + Mana Throat)
          const timeToSnap = snapTime - elapsed;
          const preSnapJitter = timeToSnap < 0.28 ? Math.sin(tNow * 65) * (1 - timeToSnap / 0.28) * 3.0 : 0;
          const openPulse = 1 + Math.sin(tNow * 8) * 0.05 + (timeToSnap < 0.28 ? 0.08 : 0);

          ctx.save();
          ctx.translate(preSnapJitter, 0);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + tNow * 0.35;
            ctx.save();
            ctx.rotate(a);
            ctx.scale(openPulse, openPulse);

            const pGrad = ctx.createLinearGradient(8, 0, 48, 0);
            pGrad.addColorStop(0, '#2e1065');
            pGrad.addColorStop(0.45, '#6b21a8');
            pGrad.addColorStop(0.85, '#9333ea');
            pGrad.addColorStop(1, '#c084fc');

            ctx.fillStyle = pGrad;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.bezierCurveTo(20, -21, 39, -19, 48, 0);
            ctx.bezierCurveTo(39, 19, 20, 21, 8, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = 'rgba(46, 16, 101, 0.55)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(12, 0);
            ctx.lineTo(41, 0);
            ctx.moveTo(20, 0);
            ctx.quadraticCurveTo(28, -8, 36, -9);
            ctx.moveTo(20, 0);
            ctx.quadraticCurveTo(28, 8, 36, 9);
            ctx.stroke();

            ctx.fillStyle = '#e9d5ff';
            ctx.beginPath();
            ctx.ellipse(26, -6, 3.4, 2.1, -0.3, 0, Math.PI * 2);
            ctx.ellipse(34, 5, 2.6, 1.8, 0.2, 0, Math.PI * 2);
            ctx.ellipse(21, 7, 2.0, 1.5, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.0;
            for (const dir of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo(35, dir * 10.5);
              ctx.quadraticCurveTo(41, dir * 15, 44, dir * 11.5);
              ctx.lineTo(40, dir * 6.5);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          }

          // Deep Arcane-Teal Throat with Luminous Mana Broth
          const throatG = ctx.createRadialGradient(0, 0, 2, 0, 0, 21);
          throatG.addColorStop(0, '#99f6e4');
          throatG.addColorStop(0.38, '#14b8a6');
          throatG.addColorStop(0.75, '#0f3d33');
          throatG.addColorStop(1, '#091518');
          ctx.fillStyle = throatG;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, 21, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          for (let th = 0; th < 10; th++) {
            const ta = (th / 10) * Math.PI * 2 + tNow * 0.6;
            ctx.save();
            ctx.rotate(ta);
            ctx.beginPath();
            ctx.moveTo(19, -2.1);
            ctx.lineTo(12.5, 0);
            ctx.lineTo(19, 2.1);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          for (let b = 0; b < 4; b++) {
            const bPhase = (tNow * 2.4 + b * 0.27) % 1;
            const ba = b * 1.7 + tNow;
            const br = 4 + b * 2.2;
            ctx.fillStyle = `rgba(153, 246, 228, ${(1 - bPhase) * 0.88})`;
            ctx.beginPath();
            ctx.arc(Math.cos(ba) * br, Math.sin(ba) * br, 2.0 + bPhase * 3.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else {
          // PHASE 2: VIOLENT SNAP-SHUT & CHOMPING 3D AMETHYST-SLATE PITCHER BULB!
          const snapImpact = postSnap < 0.22 ? Math.sin((postSnap / 0.22) * Math.PI) : 0;
          const chew = Math.sin(tNow * 14);
          const sxScale = 1 + chew * 0.08 + snapImpact * 0.22;
          const syScale = 1 - chew * 0.07 - snapImpact * 0.14;

          // 2.5D Elliptical Snap-Burst Shockwave
          if (postSnap < 0.32) {
            const spAlpha = (1 - postSnap / 0.32) * 0.82;
            ctx.strokeStyle = `rgba(192, 132, 252, ${spAlpha})`;
            ctx.lineWidth = 4.2 * (1 - postSnap / 0.32);
            ctx.beginPath();
            ctx.ellipse(0, 0, 36 + postSnap * 145, (36 + postSnap * 145) * 0.72, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.save();
          ctx.scale(sxScale, syScale);

          const bulbG = ctx.createRadialGradient(-12, -12, 4, 0, 0, 42);
          bulbG.addColorStop(0, '#c084fc');
          bulbG.addColorStop(0.32, '#7e22ce');
          bulbG.addColorStop(0.72, '#4c1d95');
          bulbG.addColorStop(1, '#1e1b4b');
          ctx.fillStyle = bulbG;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.ellipse(0, 0, 39, 35, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(30, 27, 75, 0.65)';
          ctx.lineWidth = 2.0;
          for (const rx of [-22, -10, 10, 22]) {
            ctx.beginPath();
            ctx.moveTo(rx * 0.65, -33);
            ctx.quadraticCurveTo(rx * 1.25, 0, rx * 0.65, 33);
            ctx.stroke();
          }

          ctx.fillStyle = 'rgba(233, 213, 255, 0.24)';
          ctx.beginPath();
          ctx.ellipse(-13, -15, 13, 6.5, -0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ddd6fe';
          ctx.beginPath();
          ctx.arc(-18, -14, 3.4, 0, Math.PI * 2);
          ctx.arc(17, -15, 2.8, 0, Math.PI * 2);
          ctx.arc(14, 16, 3.2, 0, Math.PI * 2);
          ctx.arc(-16, 15, 2.6, 0, Math.PI * 2);
          ctx.fill();

          const jawSpread = Math.max(0, chew * 2.4);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 4.0;
          ctx.beginPath();
          ctx.moveTo(-33, -2);
          ctx.quadraticCurveTo(0, 6, 33, -2);
          ctx.stroke();

          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 1.8 + jawSpread * 0.4;
          ctx.beginPath();
          ctx.moveTo(-27, -1);
          ctx.quadraticCurveTo(0, 5, 27, -1);
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.15;
          for (let j = -25; j <= 25; j += 8.5) {
            const curveY = (1 - (j / 33) * (j / 33)) * 3.5;
            ctx.beginPath();
            ctx.moveTo(j - 3.5, curveY - 2 - jawSpread);
            ctx.lineTo(j, curveY + 9.2 - jawSpread * 0.3);
            ctx.lineTo(j + 3.5, curveY - 2 - jawSpread);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(j + 0.6, curveY + 2 + jawSpread);
            ctx.lineTo(j + 4.1, curveY - 8.8 + jawSpread * 0.3);
            ctx.lineTo(j + 7.6, curveY + 2 + jawSpread);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();

          for (let sp = 0; sp < 10; sp++) {
            const spCycle = (tNow * 1.45 + sp * 0.17) % 1;
            const spAng = sp * 1.9 + tNow * 1.2;
            const spR = 14 + (sp % 4) * 11;
            const sx = Math.cos(spAng) * spR;
            const sy = Math.sin(spAng) * spR * 0.55 - spCycle * 44;
            ctx.globalAlpha = Math.sin(spCycle * Math.PI) * 0.85 * wilt;
            ctx.fillStyle = sp % 2 === 0 ? '#5eead4' : '#c084fc';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.3 + (sp % 2) * 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        ctx.restore();
        ctx.restore();
        continue;
      }

      if (zone.kind === 'shadow_bind_zone') {
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const elapsed = Math.max(0, zone.duration - zone.remaining);
        const fade = zone.remaining < 0.45 ? Math.max(0, zone.remaining / 0.45) : 1;
        const grow = Math.min(1, elapsed / 0.28);
        const easeGrow = 1 - Math.pow(1 - grow, 3);
        const pulse = 0.8 + Math.sin(tNow * 5.2) * 0.2;

        // 1. 2.5D Pitch-Black Obsidian Ritual Pool (perspective-tilted ellipse)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(easeGrow, easeGrow * 0.62);

        const poolGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        poolGrad.addColorStop(0, `rgba(4, 4, 7, ${0.92 * fade})`);
        poolGrad.addColorStop(0.5, `rgba(15, 15, 22, ${0.76 * fade})`);
        poolGrad.addColorStop(0.84, `rgba(30, 27, 46, ${0.46 * fade})`);
        poolGrad.addColorStop(1, 'rgba(9, 9, 14, 0)');
        ctx.fillStyle = poolGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // 2. Ash-Slate Rune Band (outer ring removed)
        ctx.save();
        ctx.rotate(tNow * 0.42);

        ctx.strokeStyle = `rgba(71, 85, 105, ${0.65 * fade})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.81, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const runes = ['ᛉ', 'ᛟ', 'ᚦ', 'ᛊ', 'ᛞ', 'ᛇ', 'ᛈ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᛗ', 'ᛒ'];
        ctx.font = `bold ${Math.max(11, Math.round(r * 0.135))}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let ri = 0; ri < runes.length; ri++) {
          const ra = (ri / runes.length) * Math.PI * 2;
          const rx = Math.cos(ra) * r * 0.88;
          const ry = Math.sin(ra) * r * 0.88;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ra + Math.PI / 2);
          ctx.fillStyle = `rgba(148, 163, 184, ${(0.55 + 0.35 * Math.sin(tNow * 5.5 + ri)) * fade})`;
          ctx.fillText(runes[ri], 0, 0);
          ctx.restore();
        }
        ctx.restore();

        // 3. Slow Counter-Rotating Pitch-Black Pentagram Binding Seal + Anchor Nodes
        ctx.save();
        ctx.rotate(-tNow * 0.55);
        const starR = r * 0.72;
        ctx.beginPath();
        for (let v = 0; v <= 5; v++) {
          const va = ((v * 2) % 5) * ((Math.PI * 2) / 5) - Math.PI / 2;
          const vx = Math.cos(va) * starR;
          const vy = Math.sin(va) * starR;
          if (v === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.strokeStyle = `rgba(6, 6, 10, ${0.95 * fade})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = `rgba(100, 116, 139, ${0.48 * fade * pulse})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Dark obsidian vertex anchor sigils
        for (let v = 0; v < 5; v++) {
          const va = (v * Math.PI * 2) / 5 - Math.PI / 2;
          const vx = Math.cos(va) * starR;
          const vy = Math.sin(va) * starR;
          ctx.fillStyle = `rgba(12, 12, 18, ${0.96 * fade})`;
          ctx.beginPath();
          ctx.arc(vx, vy, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(148, 163, 184, ${0.72 * fade * pulse})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(vx, vy, 7.2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Inner Shackled Ring
        ctx.strokeStyle = `rgba(9, 9, 13, ${0.94 * fade})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Grounded rim shadow wisps
        for (let w = 0; w < 4; w++) {
          const wa = tNow * 1.4 + (w * Math.PI * 2) / 4;
          const wx = Math.cos(wa) * r * 0.62;
          const wy = Math.sin(wa) * r * 0.62;
          const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, 20);
          wg.addColorStop(0, `rgba(4, 4, 8, ${0.78 * fade})`);
          wg.addColorStop(1, 'rgba(4, 4, 8, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.arc(wx, wy, 20, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // 4. Inward-Clamping Cursed Shadow Chains (2.5D upright arcs gripping the center)
        for (let c = 0; c < 6; c++) {
          const ca = (c / 6) * Math.PI * 2 + Math.sin(tNow * 0.8 + c) * 0.06;
          const rimX = cx + Math.cos(ca) * r * 0.88 * easeGrow;
          const rimY = cy + Math.sin(ca) * r * 0.88 * 0.62 * easeGrow;
          const tipX = cx + Math.cos(ca) * r * 0.24 * easeGrow;
          const tipY = cy + Math.sin(ca) * r * 0.24 * 0.62 * easeGrow;
          const archH = (28 + Math.sin(tNow * 5.2 + c * 1.3) * 6) * easeGrow * fade;
          const midX = (rimX + tipX) * 0.5;
          const midY = (rimY + tipY) * 0.5 - archH;

          // Pitch-black obsidian chain body
          ctx.strokeStyle = `rgba(6, 6, 10, ${0.95 * fade})`;
          ctx.lineWidth = 4.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(rimX, rimY);
          ctx.quadraticCurveTo(midX, midY, tipX, tipY);
          ctx.stroke();

          // Dark iron link glints
          ctx.strokeStyle = `rgba(100, 116, 139, ${0.68 * fade})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 5]);
          ctx.lineDashOffset = -tNow * 14;
          ctx.beginPath();
          ctx.moveTo(rimX, rimY);
          ctx.quadraticCurveTo(midX, midY, tipX, tipY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Binding anchor stake at rim
          ctx.fillStyle = `rgba(148, 163, 184, ${0.85 * fade})`;
          ctx.beginPath();
          ctx.arc(rimX, rimY, 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        continue;
      }

      if (zone.kind === 'crystal_zone') {
        // Glowing Amethyst Crystal Field (Expanding Crystal Surge & Arcane Boulder slowing crystal zone!)
        const pulse = 0.75 + Math.sin(state.elapsedTime * 5.2) * 0.25;
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const isExpanding =
          zone.startRadius !== undefined &&
          zone.endRadius !== undefined &&
          zone.endRadius > zone.startRadius;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.62);
        const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
        grad.addColorStop(0, `rgba(216, 180, 254, ${0.44 * pulse})`);
        grad.addColorStop(0.55, `rgba(147, 51, 234, ${0.3 * pulse})`);
        grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (isExpanding) {
          // Faceted amethyst crystal clusters erupting outward as the zone expands!
          const shardCount = r >= 105 ? 9 : r >= 75 ? 6 : 4;
          for (let i = 0; i < shardCount; i++) {
            const a = (i / shardCount) * Math.PI * 2 + 0.4;
            const distR = i === 0 ? 0 : r * (0.38 + (i % 3) * 0.21);
            const sx = cx + Math.cos(a) * distR;
            const sy = cy + Math.sin(a) * distR * 0.62;
            const sh = (i === 0 ? 22 : 13 + (i % 3) * 3.5) * (0.85 + ratio * 0.25);

            ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#c084fc';
            ctx.beginPath();
            ctx.moveTo(sx - 6, sy + 2);
            ctx.lineTo(sx - 3, sy - sh * 0.75);
            ctx.lineTo(sx, sy - sh);
            ctx.lineTo(sx + 5, sy - sh * 0.65);
            ctx.lineTo(sx + 6, sy + 2);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#f5d0fe';
            ctx.beginPath();
            ctx.moveTo(sx - 1, sy - sh * 0.9);
            ctx.lineTo(sx + 2, sy - sh * 0.55);
            ctx.lineTo(sx - 1, sy - sh * 0.35);
            ctx.closePath();
            ctx.fill();
          }
        }

        ctx.restore();
        continue;
      }

      if (zone.kind === 'gravity_well_zone') {
        // Chronomancer Gravity Well: inward-spiraling cyan/indigo spacetime suction streams (no outer ring)
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const fadeIn = Math.min(1, (zone.duration - zone.remaining) / 0.2);
        const fadeOut = zone.remaining < 0.4 ? Math.max(0, zone.remaining / 0.4) : 1;
        const zAlpha = fadeIn * fadeOut;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.58);

        const coreG = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.9);
        coreG.addColorStop(0, `rgba(8, 51, 68, ${0.72 * zAlpha})`);
        coreG.addColorStop(0.45, `rgba(6, 182, 212, ${0.28 * zAlpha})`);
        coreG.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = coreG;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
        ctx.fill();

        // 5 inward-spiraling spacetime suction streams
        for (let s = 0; s < 5; s++) {
          const baseAng = (s / 5) * Math.PI * 2 + tNow * 2.2;
          const phase = (tNow * 1.3 + s * 0.2) % 1;
          const rStart = r * (0.95 - phase * 0.4);
          const rEnd = Math.max(10, r * (0.28 - phase * 0.18));
          const alpha = Math.sin(phase * Math.PI) * 0.78 * zAlpha;
          ctx.strokeStyle = s % 2 === 0 ? `rgba(103, 232, 249, ${alpha})` : `rgba(165, 243, 252, ${alpha})`;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.cos(baseAng) * rStart, Math.sin(baseAng) * rStart);
          ctx.quadraticCurveTo(
            Math.cos(baseAng + 0.7) * ((rStart + rEnd) * 0.55),
            Math.sin(baseAng + 0.7) * ((rStart + rEnd) * 0.55),
            Math.cos(baseAng + 1.35) * rEnd,
            Math.sin(baseAng + 1.35) * rEnd,
          );
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      if (zone.kind === 'napalm_zone') {
        // Inferno Tower Napalm Field: organic blazing amber-orange pool + flickering flame tongues (no outer ring)
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const fadeIn = Math.min(1, (zone.duration - zone.remaining) / 0.2);
        const fadeOut = zone.remaining < 0.45 ? Math.max(0, zone.remaining / 0.45) : 1;
        const zAlpha = fadeIn * fadeOut;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.6);

        const napGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
        napGrad.addColorStop(0, `rgba(253, 224, 71, ${0.42 * zAlpha})`);
        napGrad.addColorStop(0.45, `rgba(249, 115, 22, ${0.48 * zAlpha})`);
        napGrad.addColorStop(0.82, `rgba(185, 28, 28, ${0.28 * zAlpha})`);
        napGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
        ctx.fillStyle = napGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 10 flickering flame tongues across the napalm pool
        for (let f = 0; f < 10; f++) {
          const ang = (f / 10) * Math.PI * 2 + Math.sin(tNow * 2 + f) * 0.2;
          const distR = r * (0.2 + ((f * 0.29) % 0.65));
          const fx = cx + Math.cos(ang) * distR;
          const fy = cy + Math.sin(ang) * distR * 0.6;
          const fh = 10 + Math.sin(tNow * 11 + f * 1.9) * 5;
          ctx.save();
          ctx.globalAlpha = 0.85 * zAlpha;
          ctx.fillStyle = f % 2 === 0 ? '#fb923c' : '#fde047';
          ctx.beginPath();
          ctx.moveTo(fx - 4, fy);
          ctx.quadraticCurveTo(fx - 2, fy - fh * 0.7, fx, fy - fh);
          ctx.quadraticCurveTo(fx + 2, fy - fh * 0.7, fx + 4, fy);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        continue;
      }

      if (zone.kind === 'magma_zone') {
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const pulse = 0.8 + Math.sin(tNow * 5.4) * 0.2;
        const fadeIn = Math.min(1, (zone.duration - zone.remaining) / 0.2);
        const fadeOut = zone.remaining < 0.45 ? Math.max(0, zone.remaining / 0.45) : 1;
        const zAlpha = fadeIn * fadeOut;

        ctx.globalAlpha = zAlpha;

        // 1. Feathered Outer Heat Glow + Organic Undulating Fluid Lava Pool (no dashed circle!)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.62);

        const outerGlow = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.12);
        outerGlow.addColorStop(0, `rgba(249, 115, 22, ${(0.28 * pulse).toFixed(3)})`);
        outerGlow.addColorStop(0.65, `rgba(185, 28, 28, ${(0.2 * pulse).toFixed(3)})`);
        outerGlow.addColorStop(1, 'rgba(127, 29, 29, 0)');
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
        ctx.fill();

        // Organic fluid perimeter path (wavy viscous boundary)
        const steps = 36;
        const buildFluidPath = (scaleR: number, phaseShift: number) => {
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            const wave =
              0.92 +
              0.055 * Math.sin(ang * 5 + tNow * 1.9 + phaseShift) +
              0.035 * Math.cos(ang * 8 - tNow * 2.6 + phaseShift * 1.7);
            const rr = r * scaleR * wave;
            const px = Math.cos(ang) * rr;
            const py = Math.sin(ang) * rr;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        // Dark cooled-magma outer rim
        buildFluidPath(1.0, 0);
        const poolGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        poolGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.76 * pulse).toFixed(3)})`);
        poolGrad.addColorStop(0.28, `rgba(251, 146, 60, ${(0.72 * pulse).toFixed(3)})`);
        poolGrad.addColorStop(0.66, 'rgba(220, 38, 38, 0.68)');
        poolGrad.addColorStop(0.9, 'rgba(124, 45, 18, 0.72)');
        poolGrad.addColorStop(1, 'rgba(69, 10, 10, 0.55)');
        ctx.fillStyle = poolGrad;
        ctx.fill();

        // Soft glowing molten meniscus edge
        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.45 * pulse).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 2. Swirling Viscous Convection Currents inside the lava pool
        for (let c = 0; c < 4; c++) {
          const baseA = (c / 4) * Math.PI * 2 + tNow * (c % 2 === 0 ? 0.55 : -0.42);
          const cr = r * (0.28 + (c % 3) * 0.18);
          ctx.beginPath();
          ctx.arc(0, 0, cr, baseA, baseA + Math.PI * 0.75);
          ctx.strokeStyle =
            c % 2 === 0
              ? `rgba(254, 249, 195, ${(0.45 * pulse).toFixed(3)})`
              : `rgba(251, 146, 60, ${(0.42 * pulse).toFixed(3)})`;
          ctx.lineWidth = 4.5 + Math.sin(tNow * 3 + c) * 1.8;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // 3. Drifting Cooled Basalt Crust Islands floating on molten magma
        for (let k = 0; k < 6; k++) {
          const ka = (k / 6) * Math.PI * 2 + tNow * 0.22 + k * 0.5;
          const kd = r * (0.42 + (k % 3) * 0.16);
          const kx = Math.cos(ka) * kd;
          const ky = Math.sin(ka) * kd;
          const kr = r * (0.09 + (k % 2) * 0.04);
          ctx.save();
          ctx.translate(kx, ky);
          ctx.rotate(ka + tNow * 0.3);
          ctx.fillStyle = 'rgba(41, 18, 12, 0.72)';
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, kr, kr * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();

        // 4. Swelling & Popping Viscous Magma Bubbles
        for (let i = 0; i < 11; i++) {
          const cycle = (tNow * 1.15 + i * 0.37) % 1;
          const a = i * 2.39996 + Math.floor(tNow * 1.15 + i * 0.37) * 0.8;
          const rPos = r * (0.15 + ((i * 29) % 65) / 100);
          const bx = cx + Math.cos(a) * rPos;
          const by = cy + Math.sin(a) * rPos * 0.62 - cycle * 4;

          if (cycle < 0.78) {
            const swell = Math.sin((cycle / 0.78) * Math.PI * 0.5);
            const br = (3.5 + (i % 3) * 2.0) * swell;
            const bGrad = ctx.createRadialGradient(bx - br * 0.25, by - br * 0.25, 0.5, bx, by, br);
            bGrad.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
            bGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.88)');
            bGrad.addColorStop(1, 'rgba(154, 52, 18, 0.75)');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.ellipse(bx, by, br, br * 0.78, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const popT = (cycle - 0.78) / 0.22;
            const popR = (5 + (i % 3) * 2) * (1 + popT * 1.1);
            ctx.strokeStyle = `rgba(254, 240, 138, ${((1 - popT) * 0.85).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(bx, by, popR, popR * 0.65, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        ctx.restore();
        continue;
      }

      if (zone.kind === 'alchemy_zone') {
        const cx = zone.position.x;
        const cy = zone.position.y;
        const r = zone.radius;
        const tNow = state.elapsedTime;
        const pulse = 0.78 + Math.sin(tNow * 5.2) * 0.22;
        const fadeIn = Math.min(1, (zone.duration - zone.remaining) / 0.22);
        const fadeOut = zone.remaining < 0.45 ? Math.max(0, zone.remaining / 0.45) : 1;
        const zAlpha = fadeIn * fadeOut;

        ctx.save();
        ctx.globalAlpha = zAlpha;

        // 1. Feathered perspective-tilted emerald-gold corrosion mist pool (no harsh dashed ring)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.62);
        const poolG = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        poolG.addColorStop(0, `rgba(217, 249, 157, ${(0.34 * pulse).toFixed(3)})`);
        poolG.addColorStop(0.38, `rgba(74, 222, 128, ${(0.32 * pulse).toFixed(3)})`);
        poolG.addColorStop(0.76, `rgba(21, 128, 61, ${(0.24 * pulse).toFixed(3)})`);
        poolG.addColorStop(1, 'rgba(5, 46, 22, 0)');
        ctx.fillStyle = poolG;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // 2. Pulsing golden inner transmutation rune ring & hex points
        const runeR = r * 0.54;
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.48 * pulse).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, runeR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.rotate(tNow * 0.65);
        ctx.strokeStyle = `rgba(190, 242, 100, ${(0.38 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        for (let tri = 0; tri < 2; tri++) {
          ctx.beginPath();
          for (let v = 0; v < 3; v++) {
            const va = tri * Math.PI + (v * Math.PI * 2) / 3;
            const vx = Math.cos(va) * runeR;
            const vy = Math.sin(va) * runeR;
            if (v === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
        ctx.restore();

        // 3. 14 popping glossy chartreuse-emerald bubbles with white specular highlight
        for (let b = 0; b < 14; b++) {
          const seed = b * 1.91 + Math.sin(b * 4.3);
          const life = (tNow * (0.68 + (b % 4) * 0.14) + (b * 0.27) % 1) % 1;
          const distR = r * (0.14 + ((b * 0.23) % 0.72));
          const ang = seed + tNow * (b % 2 === 0 ? 0.18 : -0.14);
          const bx = cx + Math.cos(ang) * distR;
          const by = cy + Math.sin(ang) * distR * 0.62 - life * 16;
          const brad = (2.8 + (b % 3) * 1.6) * Math.sin(life * Math.PI);
          if (brad <= 0.6) continue;
          const bFill = b % 3 === 0 ? 'rgba(217, 249, 157, 0.85)' : b % 3 === 1 ? 'rgba(74, 222, 128, 0.82)' : 'rgba(254, 240, 138, 0.76)';
          ctx.fillStyle = bFill;
          ctx.strokeStyle = 'rgba(5, 46, 22, 0.58)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(bx, by, brad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
          ctx.beginPath();
          ctx.arc(bx - brad * 0.32, by - brad * 0.32, Math.max(0.7, brad * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }

        // 4. 8 curling emerald-gold vapor wisps rising from the corrosion pool
        for (let w = 0; w < 8; w++) {
          const wp = (tNow * 0.55 + w * 0.125) % 1;
          const wa = (w / 8) * Math.PI * 2 + tNow * 0.35;
          const wr = r * (0.28 + (w % 3) * 0.2);
          const wx = cx + Math.cos(wa) * wr + Math.sin(wp * 5.2 + w) * 8;
          const wy = cy + Math.sin(wa) * wr * 0.62 - wp * 34;
          const prad = (10 + (w % 3) * 4) * (0.7 + wp * 0.6);
          const wAlpha = Math.sin(wp * Math.PI) * 0.34;
          const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, prad);
          wg.addColorStop(0, w % 2 === 0 ? `rgba(187, 247, 208, ${wAlpha})` : `rgba(254, 240, 138, ${wAlpha})`);
          wg.addColorStop(1, 'rgba(21, 128, 61, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.arc(wx, wy, prad, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        continue;
      }

      if (zone.kind === 'vines') {
        const fadeOut = zone.remaining < 0.4 ? Math.max(0, zone.remaining / 0.4) : 1;
        ctx.globalAlpha = 0.24 * fadeOut;
        ctx.fillStyle = 'rgba(14, 12, 10, 0.55)';
        ctx.beginPath();
        ctx.ellipse(
          zone.position.x,
          zone.position.y,
          zone.radius * 0.88,
          zone.radius * 0.56,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
        continue;
      }

      // Arrow Rain: Authentic sky-to-ground volley of falling arrows, landing shadows, impacts & stuck shafts!
      const cx = zone.position.x;
      const cy = zone.position.y;
      const r = zone.radius;
      const tNow = state.elapsedTime;
      const fadeIn = Math.min(1, (zone.duration - zone.remaining) / 0.2);
      const fadeOut = zone.remaining < 0.4 ? Math.max(0, zone.remaining / 0.4) : 1;
      const zAlpha = fadeIn * fadeOut;
      const isPoisonRain = Boolean(zone.poisonPctPerSec);

      ctx.globalAlpha = zAlpha;

      // 2. 28 Cyclical Falling Arrows Dropping From High Sky -> Ground + Impact + Stuck Quivering Shafts!
      const arrowCount = 28;
      const fallTiltX = -0.15; // Slight crisp wind-swept angle (~8.5 deg) from upper-left to lower-right
      const dropHeight = 255;

      for (let i = 0; i < arrowCount; i++) {
        // Deterministic pseudo-random scatter across elliptical zone
        const seed1 = Math.sin(i * 12.9898) * 43758.5453;
        const seed2 = Math.sin(i * 78.233) * 43758.5453;
        const u = seed1 - Math.floor(seed1);
        const v = seed2 - Math.floor(seed2);
        const ang = u * Math.PI * 2;
        const distR = Math.sqrt(v) * r * 0.9;
        const landX = cx + Math.cos(ang) * distR;
        const landY = cy + Math.sin(ang) * distR * 0.62;

        // Each arrow cycles every ~0.85s: 0.00..0.42 falling from sky, 0.42..0.85 stuck in ground & fading
        const speed = 1.18 + (i % 4) * 0.14;
        const cycle = (tNow * speed + (i * 0.6180339) % 1) % 1;

        if (cycle < 0.44) {
          // FALLING PHASE (high sky -> ground impact)
          const fallP = cycle / 0.44;
          const easeFall = fallP * fallP; // Accelerates downward due to gravity!
          const curH = dropHeight * (1 - easeFall);
          const ax = landX + curH * fallTiltX;
          const ay = landY - curH;

          // Ground target shadow grows & darkens as arrow nears ground
          const shAlpha = (0.12 + 0.42 * easeFall) * zAlpha;
          ctx.fillStyle = `rgba(12, 18, 10, ${shAlpha})`;
          ctx.beginPath();
          ctx.ellipse(landX, landY, 6 - 3 * easeFall, 2.6 - 1.2 * easeFall, 0, 0, Math.PI * 2);
          ctx.fill();

          // Wind-streak motion blur behind falling arrow
          const trailLen = 28 + 22 * fallP;
          const dxDir = -fallTiltX;
          const dyDir = 1;
          const dirLen = Math.hypot(dxDir, dyDir);
          const ux = dxDir / dirLen;
          const uy = dyDir / dirLen;

          ctx.strokeStyle = isPoisonRain
            ? `rgba(163, 230, 53, ${(0.38 + 0.5 * fallP) * zAlpha})`
            : `rgba(187, 247, 208, ${(0.28 + 0.48 * fallP) * zAlpha})`;
          ctx.lineWidth = isPoisonRain ? 2.2 : 1.6;
          ctx.beginPath();
          ctx.moveTo(ax - ux * trailLen, ay - uy * trailLen);
          ctx.lineTo(ax, ay);
          ctx.stroke();

          // Detailed falling arrow (fletching -> oak shaft -> steel/venom broadhead)
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(Math.atan2(uy, ux));
          // Oak shaft
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.moveTo(-16, 0);
          ctx.lineTo(2, 0);
          ctx.stroke();
          ctx.strokeStyle = isPoisonRain ? '#bef264' : '#fde68a';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Emerald/venom fletching feathers at tail
          ctx.fillStyle = isPoisonRain
            ? (i % 2 === 0 ? '#a3e635' : '#4ade80')
            : (i % 3 === 0 ? '#86efac' : '#4ade80');
          ctx.beginPath();
          ctx.moveTo(-16, 0);
          ctx.lineTo(-21, -3.6);
          ctx.lineTo(-12, -1.2);
          ctx.lineTo(-12, 1.2);
          ctx.lineTo(-21, 3.6);
          ctx.closePath();
          ctx.fill();
          // Gleaming steel or venom arrowhead
          ctx.fillStyle = isPoisonRain ? '#a3e635' : '#f8fafc';
          ctx.strokeStyle = isPoisonRain ? '#14532d' : '#0f172a';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(7, 0);
          ctx.lineTo(0, -3.2);
          ctx.lineTo(1.5, 0);
          ctx.lineTo(0, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // IMPACT + QUIVERING STUCK ARROW PHASE
          const stuckP = (cycle - 0.44) / 0.56;
          const stuckAlpha = (1 - Math.pow(stuckP, 1.8)) * zAlpha;

          // Impact dust & emerald/venom spark ring right at touchdown (stuckP < 0.35)
          if (stuckP < 0.35) {
            const impP = stuckP / 0.35;
            ctx.strokeStyle = isPoisonRain
              ? `rgba(163, 230, 53, ${(1 - impP) * 0.92 * zAlpha})`
              : `rgba(190, 242, 100, ${(1 - impP) * 0.85 * zAlpha})`;
            ctx.lineWidth = (isPoisonRain ? 2.2 : 1.8) * (1 - impP * 0.5);
            ctx.beginPath();
            ctx.ellipse(landX, landY, 4 + impP * 11, 2 + impP * 5.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Subtle rising venom droplets on Lv.50 poison arrow rain
          if (isPoisonRain && i % 2 === 0 && stuckP < 0.65) {
            const vp = stuckP / 0.65;
            const vx = landX + Math.sin(i * 3.7 + vp * 4.5) * 8;
            const vy = landY - vp * 20;
            ctx.fillStyle = `rgba(163, 230, 53, ${(1 - vp) * 0.78 * zAlpha})`;
            ctx.beginPath();
            ctx.arc(vx, vy, 2.2 * (1 - vp * 0.4), 0, Math.PI * 2);
            ctx.fill();
          }

          // Angled arrow planted in the earth, quivering briefly from impact
          const quiver = stuckP < 0.25 ? Math.sin(stuckP * 85) * (1 - stuckP / 0.25) * 0.14 : 0;
          ctx.save();
          ctx.globalAlpha = stuckAlpha;
          ctx.translate(landX, landY);
          ctx.rotate(Math.atan2(1, -fallTiltX) + quiver);
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(-13, 0);
          ctx.lineTo(-1, 0);
          ctx.stroke();
          ctx.strokeStyle = isPoisonRain ? '#bef264' : '#fde68a';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = isPoisonRain ? '#a3e635' : '#4ade80';
          ctx.beginPath();
          ctx.moveTo(-13, 0);
          ctx.lineTo(-18, -3.2);
          ctx.lineTo(-10, -1);
          ctx.lineTo(-10, 1);
          ctx.lineTo(-18, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    // Tesla Overclock 2+ Continuous Pulsing Electromagnetic Field Aura!
    for (const tower of state.towers) {
      if (tower.specializationId !== 'tesla' || tower.overclockLevel < 2) continue;
      const ocLv = tower.overclockLevel;
      const fieldR = 100 + (ocLv - 2) * 10;
      const pulse = 0.65 + Math.sin(state.elapsedTime * 5 + tower.position.x * 0.02) * 0.35;

      ctx.save();
      ctx.save();
      ctx.translate(tower.position.x, tower.position.y);
      ctx.scale(1, 0.62);
      const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, fieldR);
      grad.addColorStop(0, `rgba(56, 189, 248, ${0.14 * pulse})`);
      grad.addColorStop(0.7, `rgba(14, 165, 233, ${0.12 * pulse})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, fieldR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
  }

  private drawRallyFlags(state: GameState): void {
    const ctx = this.ctx;
    for (const tower of state.towers) {
      if ((tower.type !== 'barracks' && tower.specializationId !== 'sorcerer') || !tower.rallyPoint) {
        continue;
      }
      const isSelected =
        state.selection.kind === 'tower' && state.selection.towerId === tower.id;
      const rp = tower.rallyPoint;
      const wave = Math.sin(state.elapsedTime * 8) * 2.5;

      ctx.save();
      if (isSelected) {
        ctx.beginPath();
        ctx.moveTo(tower.position.x, tower.position.y);
        ctx.lineTo(rp.x, rp.y);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle =
          tower.specializationId === 'sorcerer'
            ? 'rgba(234, 88, 12, 0.85)'
            : 'rgba(37, 99, 235, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y + 4);
      ctx.lineTo(rp.x, rp.y - 18);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle =
        tower.specializationId === 'sorcerer'
          ? '#f97316'
          : tower.specializationId === 'paladins'
            ? '#facc15'
            : tower.specializationId === 'barbarians'
              ? '#ef4444'
              : tower.specializationId === 'magic_school'
                ? '#8b5cf6'
                : '#3b82f6';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rp.x, rp.y - 18);
      ctx.lineTo(rp.x + 15, rp.y - 13 + wave);
      ctx.lineTo(rp.x, rp.y - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHero(hero: HeroInstance, state: GameState): void {
    const ctx = this.ctx;
    const cfg = HERO_MAP[hero.configId];
    const isSelected = state.selection.kind === 'hero';
    const hAnim = this.anim.getUnitAnim('hero', hero.position);

    ctx.save();

    if (!hero.isAlive) {
      const sp = state.map.heroSpawnPoint;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 20, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24, 18, 14, 0.8)';
      ctx.fill();
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`부활 ${Math.ceil(hero.respawnTimer)}s`, sp.x, sp.y + 4);
      ctx.restore();
      return;
    }

    if (hero.moveTarget) {
      ctx.beginPath();
      ctx.moveTo(hero.position.x, hero.position.y);
      ctx.lineTo(hero.moveTarget.x, hero.moveTarget.y);
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(255, 250, 210, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(hero.moveTarget.x, hero.moveTarget.y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    if (hero.berserkerTimer > 0) {
      ctx.beginPath();
      ctx.ellipse(hero.position.x, hero.position.y + 8, 28, 12, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    if (hero.eclipseDarkForm && state.inventory.equipmentSlots.includes('eclipse_cuirass')) {
      ctx.beginPath();
      ctx.arc(hero.position.x, hero.position.y - 4, 34, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    if (hero.configId === 'terrak' && hero.terrakWallTimer > 0) {
      const pulse = 0.7 + Math.sin(state.elapsedTime * 5.2) * 0.3;
      ctx.beginPath();
      ctx.ellipse(hero.position.x, hero.position.y, 125, 125 * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.09 * pulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(232, 121, 249, ${0.62 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([9, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const isTerrakWall = hero.configId === 'terrak' && hero.terrakWallTimer > 0;
    const holdInPlace = isTerrakWall || hAnim.skillCastTimer <= 0;
    const x = holdInPlace ? hero.position.x : hero.position.x + hAnim.lungeX;
    const y = holdInPlace ? hero.position.y : hero.position.y + hAnim.lungeY;
    if (hero.bladeDanceTimer > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (hero.damageReductionTimer > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
      ctx.fill();
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else if (hero.configId === 'ignis' && hero.passiveBuffTimer > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 25, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(192, 132, 252, 0.26)';
      ctx.fill();
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    const originalHeroImg =
      hero.configId === 'baldur' && this.assets.getSource('hero_tank') === 'local'
        ? this.assets.getSprite('hero_tank')
        : hero.configId === 'alchemist' && this.assets.getSource('hero_alchemist') === 'local'
          ? this.assets.getSprite('hero_alchemist')
          : null;
    const bounds = this.heroArt.drawHero(
      ctx,
      hero,
      hAnim,
      isSelected,
      state.elapsedTime,
      originalHeroImg,
    );

    this.drawHealthBar(bounds.drawX, bounds.topY - 12, 46, 4.8, hero.hp / hero.maxHp, '#facc15');
    this.drawHealthBar(
      bounds.drawX,
      bounds.topY - 6,
      46,
      3.4,
      hero.maxMp > 0 ? hero.mp / hero.maxMp : 0,
      '#a855f7',
    );
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.88)';
    ctx.lineWidth = 3;
    const shortName = cfg.name.split(' ')[0];
    const nameLabel = hero.level >= 10 ? `★Lv.${hero.level} ${shortName}` : `Lv.${hero.level} ${shortName}`;
    ctx.strokeText(nameLabel, bounds.drawX, y + 26);
    ctx.fillStyle = hero.level >= 10 ? '#fde047' : '#fef3c7';
    ctx.fillText(nameLabel, bounds.drawX, y + 26);

    ctx.restore();
  }

  private drawSingleEnemy(enemy: EnemyInstance, time: number): void {
    const cfg = ENEMY_MAP[enemy.configId];
    if (!cfg) return;

    const ctx = this.ctx;
    const eAnim = this.anim.getUnitAnim(enemy.id, enemy.position);

    // If enemy is being sucked into Mordred's Hellgate, shrink & twist it smoothly into the portal!
    let hellgateScale = 1;
    let hellgateAlpha = 1;
    let hellgateSpin = 0;
    if (enemy.hellgateTimer !== undefined && enemy.hellgateDuration) {
      const totalP = Math.max(0, Math.min(1, 1 - enemy.hellgateTimer / enemy.hellgateDuration));
      const pullP = totalP < 0.22 ? 0 : (totalP - 0.22) / 0.78;
      hellgateScale = Math.max(0.06, 1 - Math.pow(pullP, 1.35) * 0.92);
      hellgateAlpha = Math.max(0, 1 - Math.pow(pullP, 2.2) * 0.85);
      hellgateSpin = pullP * 1.8;
    }
    ctx.save();
    if (hellgateScale < 0.999) {
      ctx.globalAlpha = hellgateAlpha;
      ctx.translate(enemy.position.x, enemy.position.y);
      ctx.rotate(hellgateSpin);
      ctx.scale(hellgateScale, hellgateScale);
      ctx.translate(-enemy.position.x, -enemy.position.y);
    }
    const enemyKey: SpriteKey =
      enemy.configId === 'iron_overlord'
        ? 'boss_phantom_lord'
        : enemy.configId === 'abyssal_archmage'
          ? 'boss_archmage_lord'
          : enemy.configId === 'pirate_lord'
            ? 'boss_pirate_lord'
            : enemy.configId === 'medusa'
              ? 'boss_medusa'
              : enemy.configId === 'skeleton_warrior'
                ? 'necro_skeleton_warrior'
                : enemy.configId === 'zombie_brute'
                  ? 'necro_zombie_boss'
                  : enemy.configId === 'skeleton_mage'
                    ? 'necro_skeleton_mage'
                    : enemy.configId === 'zombie_runner'
                      ? 'necro_zombie_runner'
                      : enemy.configId === 'gargoyle_fiend'
                        ? 'necro_gargoyle'
                        : enemy.configId === 'necrolord'
                          ? 'necro_overlord'
                          : enemy.configId === 'banshee'
                            ? 'necro_banshee'
                            : enemy.configId === 'mecha_scout'
                              ? 'mecha_scout'
                              : enemy.configId === 'mecha_tank'
                                ? 'mecha_tank'
                                : enemy.configId === 'mecha_sniper'
                                  ? 'mecha_sniper'
                                  : enemy.configId === 'mecha_striker'
                                    ? 'mecha_striker'
                                    : enemy.configId === 'mecha_drone'
                                      ? 'mecha_drone'
                                      : enemy.configId === 'mecha_overlord'
                                        ? 'mecha_overlord'
                                        : this.getEnemySpriteKey(enemy.archetype);

    let drawX = enemy.position.x + eAnim.knockX;
    let topY = enemy.position.y - enemy.radius - 12;
    let bottomY = enemy.position.y + enemy.radius + 10;
    const isCustomThemedEnemy =
      enemy.configId === 'magma_slime' ||
      enemy.configId === 'obsidian_golem' ||
      enemy.configId === 'flame_acolyte' ||
      enemy.configId === 'ash_drake' ||
      enemy.configId === 'pyro_bomber' ||
      enemy.configId === 'ignis_colossus' ||
      enemy.configId === 'ice_elemental' ||
      enemy.configId === 'yeti_guardian' ||
      enemy.configId === 'ice_monolith' ||
      enemy.configId === 'ice_wyvern' ||
      enemy.configId === 'yeti_hunter' ||
      enemy.configId === 'frost_emperor';

    if (enemy.isFrog) {
      const metrics = this.enemyArt.drawEnemy(ctx, enemy, eAnim, time);
      drawX = metrics.drawX;
      topY = metrics.topY;
      bottomY = metrics.bottomY;
    } else if (enemy.configId === 'medusa' && this.medusaRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Emerald Medusa Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 70);
      aura.addColorStop(0, `rgba(110, 231, 183, ${0.46 * pulse})`);
      aura.addColorStop(0.6, `rgba(16, 185, 129, ${0.3 * pulse})`);
      aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(6, 28, 22, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.medusaRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'pirate_lord' && this.pirateBossRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Spectral teal-gold Pirate Lord Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      aura.addColorStop(0, `rgba(45, 212, 191, ${0.46 * pulse})`);
      aura.addColorStop(0.58, `rgba(250, 204, 21, ${0.24 * pulse})`);
      aura.addColorStop(1, 'rgba(20, 184, 166, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(6, 22, 26, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 19, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.pirateBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'frost_emperor' && this.frostEmperorRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Glacial Frost Emperor Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      aura.addColorStop(0, `rgba(125, 211, 252, ${0.48 * pulse})`);
      aura.addColorStop(0.6, `rgba(14, 165, 233, ${0.32 * pulse})`);
      aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(8, 20, 36, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.frostEmperorRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'frost_titan' && this.frostTitanRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Glacial Frost Titan Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      aura.addColorStop(0, `rgba(186, 230, 253, ${0.48 * pulse})`);
      aura.addColorStop(0.6, `rgba(2, 132, 199, ${0.32 * pulse})`);
      aura.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(8, 22, 40, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.frostTitanRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'ice_elemental' && this.iceGruntRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 10 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(8, 22, 40, 0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius * 1.25, enemy.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.iceGruntRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 10;
    } else if (enemy.configId === 'yeti_hunter' && this.yetiHunterRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 10 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(8, 22, 40, 0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius * 1.3, enemy.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.yetiHunterRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 10;
    } else if (enemy.configId === 'ice_wyvern' && this.iceWyvernRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y - 38 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(6, 18, 34, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 44, enemy.radius * 1.45, enemy.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.iceWyvernRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 14;
    } else if (enemy.configId === 'ice_monolith' && this.iceMageRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 10 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(8, 22, 40, 0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius * 1.25, enemy.radius * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.iceMageRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 10;
    } else if (enemy.configId === 'yeti_guardian' && this.iceRamRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 10 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(8, 22, 40, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius * 1.4, enemy.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.iceRamRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 12;
    } else if (this.necroRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      const isNecroBoss = enemy.configId === 'zombie_brute' || enemy.configId === 'necrolord';
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY =
        (enemy.isFlying
          ? enemy.position.y - 36
          : enemy.position.y + (isNecroBoss ? 12 : 10)) +
        eAnim.knockY +
        eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      if (isNecroBoss) {
        const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
        ctx.save();
        ctx.scale(1, 0.52);
        const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
        aura.addColorStop(0, `rgba(34, 211, 238, ${0.44 * pulse})`);
        aura.addColorStop(0.6, `rgba(16, 185, 129, ${0.3 * pulse})`);
        aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = 'rgba(8, 22, 18, 0.54)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.32)' : 'rgba(10, 6, 18, 0.48)';
        ctx.beginPath();
        ctx.ellipse(0, enemy.isFlying ? 46 : 0, enemy.radius * 1.2, enemy.radius * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const unitTopOffset = this.necroRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = isNecroBoss ? drawY + 12 : drawY + 10;
    } else if (this.desertRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      const isDesertBoss = enemy.configId === 'egypt_pharaoh' || enemy.configId === 'egypt_sphinx';
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY =
        (enemy.isFlying
          ? enemy.position.y - 38
          : enemy.position.y + (isDesertBoss ? 12 : 10)) +
        eAnim.knockY +
        eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      if (isDesertBoss) {
        const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
        ctx.save();
        ctx.scale(1, 0.50);
        const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 76);
        aura.addColorStop(0, `rgba(254, 240, 138, ${0.46 * pulse})`);
        aura.addColorStop(0.55, `rgba(245, 158, 11, ${0.28 * pulse})`);
        aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 76, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = 'rgba(24, 16, 6, 0.54)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.30)' : 'rgba(20, 14, 6, 0.46)';
        ctx.beginPath();
        ctx.ellipse(
          0,
          enemy.isFlying ? 46 : 0,
          enemy.radius * 1.25,
          enemy.radius * 0.52,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      const unitTopOffset = this.desertRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = isDesertBoss ? drawY + 12 : drawY + 10;
    } else if (this.abyssalRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      const isAbyssalBoss = enemy.configId === 'abyss_kraken' || enemy.configId === 'abyss_leviathan';
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY =
        (enemy.isFlying
          ? enemy.position.y - 38
          : enemy.position.y + (isAbyssalBoss ? 12 : 10)) +
        eAnim.knockY +
        eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      if (isAbyssalBoss) {
        const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
        ctx.save();
        ctx.scale(1, 0.50);
        const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 78);
        if (enemy.configId === 'abyss_kraken') {
          aura.addColorStop(0, `rgba(103, 232, 249, ${0.46 * pulse})`);
          aura.addColorStop(0.55, `rgba(79, 70, 229, ${0.30 * pulse})`);
          aura.addColorStop(1, 'rgba(79, 70, 229, 0)');
        } else {
          aura.addColorStop(0, `rgba(34, 211, 238, ${0.44 * pulse})`);
          aura.addColorStop(0.55, `rgba(244, 63, 94, ${0.24 * pulse})`);
          aura.addColorStop(1, 'rgba(13, 148, 136, 0)');
        }
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 78, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = 'rgba(6, 18, 28, 0.54)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.30)' : 'rgba(6, 18, 28, 0.46)';
        ctx.beginPath();
        ctx.ellipse(
          0,
          enemy.isFlying ? 46 : 0,
          enemy.radius * 1.25,
          enemy.radius * 0.52,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      const unitTopOffset = this.abyssalRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = isAbyssalBoss ? drawY + 12 : drawY + 10;
    } else if (this.mechanicRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      const isMechaBoss = enemy.configId === 'mecha_overlord';
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY =
        (enemy.isFlying
          ? enemy.position.y - 36
          : enemy.position.y + (isMechaBoss ? 12 : 10)) +
        eAnim.knockY +
        eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      if (isMechaBoss) {
        const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
        ctx.save();
        ctx.scale(1, 0.52);
        const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
        aura.addColorStop(0, `rgba(249, 115, 22, ${0.48 * pulse})`);
        aura.addColorStop(0.6, `rgba(220, 38, 38, ${0.32 * pulse})`);
        aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = 'rgba(24, 14, 10, 0.54)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.32)' : 'rgba(10, 12, 18, 0.48)';
        ctx.beginPath();
        ctx.ellipse(0, enemy.isFlying ? 46 : 0, enemy.radius * 1.25, enemy.radius * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const unitTopOffset = this.mechanicRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = isMechaBoss ? drawY + 12 : drawY + 10;
    } else if (!enemy.isFrog && this.highlandRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY =
        (enemy.isFlying ? enemy.position.y - 36 : enemy.position.y + 10) +
        eAnim.knockY +
        eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.32)' : 'rgba(10, 12, 18, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, enemy.isFlying ? 46 : 0, enemy.radius * 1.2, enemy.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.highlandRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 10;
    } else if (enemy.configId === 'ignis_colossus' && this.ignisBossRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Volcanic Ignis Colossus Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      aura.addColorStop(0, `rgba(251, 146, 60, ${0.5 * pulse})`);
      aura.addColorStop(0.6, `rgba(220, 38, 38, ${0.34 * pulse})`);
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(28, 12, 8, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.ignisBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'caldera_colossus' && this.calderaBossRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Volcanic Caldera Colossus Boss aura & ground shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      aura.addColorStop(0, `rgba(251, 146, 60, ${0.5 * pulse})`);
      aura.addColorStop(0.6, `rgba(220, 38, 38, ${0.34 * pulse})`);
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(28, 12, 8, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.calderaBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (enemy.configId === 'ash_drake' && this.ashDrakeRig.isReady()) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y - 38 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(20, 8, 6, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 44, enemy.radius * 1.4, enemy.radius * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.ashDrakeRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 14;
    } else if (this.volcanicRig.isReady(enemy.configId)) {
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 10 + eAnim.knockY + eAnim.lungeY;

      ctx.save();
      ctx.translate(drawX, drawY);

      ctx.fillStyle = 'rgba(20, 8, 6, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius * 1.45, enemy.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      const unitTopOffset = this.volcanicRig.draw(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - unitTopOffset;
      bottomY = drawY + 10;
    } else if (
      (enemy.configId === 'iron_overlord' || enemy.configId === 'abyssal_archmage') &&
      this.bossRig.isReady(enemy.configId)
    ) {
      const isArchmageBoss = enemy.configId === 'abyssal_archmage';
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      drawX = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const drawY = enemy.position.y + 12 + eAnim.knockY + eAnim.lungeY;
      const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

      ctx.save();
      ctx.translate(drawX, drawY);

      // Giant Raid-Boss spectral aura & ground drop shadow
      ctx.save();
      ctx.scale(1, 0.52);
      const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
      if (isArchmageBoss) {
        aura.addColorStop(0, `rgba(232, 121, 249, ${0.48 * pulse})`);
        aura.addColorStop(0.6, `rgba(147, 51, 234, ${0.32 * pulse})`);
        aura.addColorStop(1, 'rgba(147, 51, 234, 0)');
      } else {
        aura.addColorStop(0, `rgba(34, 211, 238, ${0.44 * pulse})`);
        aura.addColorStop(0.6, `rgba(16, 185, 129, ${0.3 * pulse})`);
        aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = isArchmageBoss ? 'rgba(24, 8, 36, 0.54)' : 'rgba(8, 22, 18, 0.54)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      const bossTopOffset = this.bossRig.drawBoss(ctx, enemy, eAnim, time, isFrozen);
      ctx.restore();

      topY = drawY - bossTopOffset;
      bottomY = drawY + 12;
    } else if (!enemy.isFrog && !isCustomThemedEnemy && this.assets.getSource(enemyKey) === 'local') {
      const img = this.assets.getSprite(enemyKey);
      if (img) {
        const isPhantomBoss = enemy.configId === 'iron_overlord';
        const isArchmageBoss = enemy.configId === 'abyssal_archmage';
        const isPirateBoss = enemy.configId === 'pirate_lord';
        const isMedusaBoss = enemy.configId === 'medusa';
        const isCustomBoss =
          isPhantomBoss ||
          isArchmageBoss ||
          isPirateBoss ||
          isMedusaBoss ||
          enemy.configId === 'zombie_brute' ||
          enemy.configId === 'necrolord' ||
          enemy.configId === 'mecha_overlord';
        const isThemedSvg = enemyKey.startsWith('necro_') || enemyKey.startsWith('mecha_');
        const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
        const isMoving = !isFrozen && !enemy.blockedById && enemy.attackSwingTimer <= 0;
        const baseDrawY = enemy.isFlying ? enemy.position.y - 36 : enemy.position.y;

        // Attack swing progress (windup -> strike)
        const attackDur = isCustomBoss ? 0.48 : 0.26;
        const swingP =
          enemy.attackSwingTimer > 0
            ? Math.max(0, Math.min(1, enemy.attackSwingTimer / attackDur))
            : 0;
        const strikeWave = swingP > 0 ? Math.sin((1 - swingP) * Math.PI) : 0;

        // Per-unit walk / float / wing-flap motion
        let bob = 0;
        let tilt = 0;
        let animScaleX = 1;
        let animScaleY = 1;

        if (isThemedSvg) {
          drawX += eAnim.lungeX;
          const phaseSeed = enemy.distanceTraveled * 0.05;
          if (enemy.configId === 'gargoyle_fiend') {
            bob = isFrozen ? 0 : Math.sin(time * 8.5 + phaseSeed) * 7.5;
            tilt = isFrozen ? 0 : Math.sin(time * 6.0 + phaseSeed) * 0.1;
            const flap = isFrozen ? 0 : Math.sin(time * 16 + phaseSeed);
            animScaleX = 1 + flap * 0.07;
            animScaleY = 1 - flap * 0.05;
          } else if (enemy.configId === 'mecha_drone') {
            bob = isFrozen ? 0 : Math.sin(time * 7.5 + phaseSeed) * 6.0;
            tilt = isFrozen ? 0 : Math.sin(time * 5.2 + phaseSeed) * 0.08;
            const hum = isFrozen ? 0 : Math.sin(time * 18 + phaseSeed);
            animScaleX = 1 + hum * 0.03;
            animScaleY = 1 - hum * 0.03;
          } else if (
            enemy.configId === 'skeleton_mage' ||
            enemy.configId === 'banshee' ||
            enemy.configId === 'necrolord'
          ) {
            bob = isFrozen ? 0 : 4 + Math.sin(time * 3.8 + phaseSeed) * 5.0;
            tilt = isFrozen ? 0 : Math.sin(time * 2.8 + phaseSeed) * 0.07;
          } else if (enemy.configId === 'zombie_runner' || enemy.configId === 'mecha_scout') {
            const p = eAnim.walkPhase * (enemy.configId === 'mecha_scout' ? 1.7 : 1.9);
            bob = isMoving ? Math.abs(Math.sin(p)) * 6.0 : 0;
            tilt = isMoving ? Math.sin(p) * 0.13 : 0;
            if (isMoving) {
              animScaleX = 1 + Math.sin(p * 2) * 0.06;
              animScaleY = 1 - Math.sin(p * 2) * 0.05;
            }
          } else if (enemy.configId === 'zombie_brute') {
            const p = eAnim.walkPhase * 0.85;
            bob = isMoving ? Math.abs(Math.sin(p)) * 5.5 : 0;
            tilt = isMoving ? Math.sin(p) * 0.09 : 0;
            if (isMoving) {
              animScaleX = 1 + Math.cos(p * 2) * 0.05;
              animScaleY = 1 - Math.cos(p * 2) * 0.05;
            }
          } else if (enemy.configId === 'mecha_tank' || enemy.configId === 'mecha_overlord') {
            const p = eAnim.walkPhase * 0.8;
            bob = isMoving ? Math.abs(Math.sin(p)) * 2.5 : 0;
            tilt = isMoving ? Math.sin(time * 22 + phaseSeed) * 0.025 : 0;
          } else if (enemy.configId === 'mecha_sniper' || enemy.configId === 'mecha_striker') {
            const p = eAnim.walkPhase * 1.15;
            bob = isMoving ? Math.abs(Math.sin(p)) * 4.5 : 0;
            tilt = isMoving ? Math.sin(p) * 0.08 : 0;
          } else {
            // skeleton_warrior march
            const p = eAnim.walkPhase * 1.35;
            bob = isMoving ? Math.abs(Math.sin(p)) * 5.2 : 0;
            tilt = isMoving ? Math.sin(p) * 0.11 : 0;
          }

          // Attack strike lunge tilt & squash-stretch
          if (strikeWave > 0) {
            const dirSign = eAnim.facingLeft ? -1 : 1;
            tilt += dirSign * strikeWave * (isCustomBoss ? 0.22 : 0.26);
            animScaleX *= 1 + strikeWave * 0.12;
            animScaleY *= 1 - strikeWave * 0.08;
          }
        } else {
          bob =
            isFrozen || enemy.blockedById
              ? 0
              : isArchmageBoss
                ? 2 + Math.sin(time * 4.2) * 3
                : Math.abs(Math.sin(eAnim.walkPhase)) * (isPhantomBoss ? 3.5 : 2.5);
          tilt =
            isFrozen || enemy.blockedById ? 0 : Math.sin(eAnim.walkPhase) * 0.05;
        }

        const drawY = baseDrawY + (isThemedSvg ? eAnim.lungeY : 0);
        const isMechaSvg = enemyKey.startsWith('mecha_');
        const mechaScale = isMechaSvg ? 1.12 : 1;
        const sz = (isCustomBoss
          ? isThemedSvg
            ? 166
            : 192
          : isThemedSvg
            ? enemy.radius * 5.0
            : enemy.radius * 2.2) * mechaScale;

        ctx.save();
        ctx.translate(drawX, drawY);

        if (isThemedSvg && !isCustomBoss) {
          ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.32)' : 'rgba(10, 6, 18, 0.48)';
          ctx.beginPath();
          ctx.ellipse(0, enemy.isFlying ? 42 : 16, enemy.radius * 1.2, enemy.radius * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isCustomBoss) {
          // Giant Raid-Boss spectral aura & ground drop shadow (2x scale)
          const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;
          ctx.save();
          ctx.translate(0, 16);
          ctx.scale(1, 0.52);
          const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 74);
          if (isArchmageBoss) {
            aura.addColorStop(0, `rgba(232, 121, 249, ${0.48 * pulse})`);
            aura.addColorStop(0.6, `rgba(147, 51, 234, ${0.32 * pulse})`);
            aura.addColorStop(1, 'rgba(147, 51, 234, 0)');
          } else if (enemy.configId === 'mecha_overlord') {
            aura.addColorStop(0, `rgba(249, 115, 22, ${0.48 * pulse})`);
            aura.addColorStop(0.6, `rgba(220, 38, 38, ${0.32 * pulse})`);
            aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
          } else {
            aura.addColorStop(0, `rgba(34, 211, 238, ${0.44 * pulse})`);
            aura.addColorStop(0.6, `rgba(16, 185, 129, ${0.3 * pulse})`);
            aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
          }
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 74, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = isArchmageBoss ? 'rgba(24, 8, 36, 0.54)' : 'rgba(8, 22, 18, 0.54)';
          ctx.beginPath();
          ctx.ellipse(0, 16, 48, 20, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.save();
        ctx.translate(0, -bob);
        ctx.rotate(tilt);
        ctx.scale(
          (eAnim.facingLeft ? -1 : 1) * eAnim.scaleX * animScaleX,
          eAnim.scaleY * animScaleY,
        );
        const filteredImg = getFilteredSprite(
          img,
          enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal',
        );
        const drawW =
          (isPirateBoss || isThemedSvg) && img.naturalHeight > 0
            ? sz * (img.naturalWidth / img.naturalHeight)
            : sz;
        if (enemy.configId === 'mecha_sniper') {
          ctx.save();
          ctx.scale(-1, 1);
          ctx.drawImage(filteredImg, -drawW / 2, isCustomBoss ? -sz + 24 : -sz / 2, drawW, sz);
          ctx.restore();
        } else {
          ctx.drawImage(filteredImg, -drawW / 2, isCustomBoss ? -sz + 24 : -sz / 2, drawW, sz);
        }

        // Themed Attack Visual Overlay (Necropolis Slash / Mechanic Muzzle & Laser Burst)
        if (isThemedSvg && strikeWave > 0.08) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, strikeWave * 1.15);
          if (enemy.configId === 'skeleton_mage') {
            ctx.strokeStyle = '#4ade80';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(16, -8, 10 + (1 - swingP) * 18, 0, Math.PI * 2);
            ctx.stroke();
          } else if (enemy.configId === 'banshee') {
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 2.4;
            for (let ring = 0; ring < 2; ring++) {
              const rRing = 12 + (1 - swingP) * 24 + ring * 8;
              ctx.beginPath();
              ctx.arc(12, -10, rRing, -0.7, 0.7);
              ctx.stroke();
            }
          } else if (enemy.configId === 'mecha_sniper') {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(14, -10);
            ctx.lineTo(42 + (1 - swingP) * 18, -10);
            ctx.stroke();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(16, -10, 5 * strikeWave, 0, Math.PI * 2);
            ctx.fill();
          } else if (
            enemy.configId === 'mecha_drone' ||
            enemy.configId === 'mecha_striker' ||
            enemy.configId === 'mecha_overlord'
          ) {
            const flashR = isCustomBoss ? 22 * strikeWave : 11 * strikeWave;
            ctx.fillStyle = enemy.configId === 'mecha_drone' ? '#38bdf8' : '#f97316';
            ctx.beginPath();
            ctx.arc(isCustomBoss ? 26 : 16, isCustomBoss ? -36 : -6, flashR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(isCustomBoss ? 26 : 16, isCustomBoss ? -36 : -6, flashR * 0.55, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const slashCol =
              enemy.configId === 'necrolord'
                ? '#22d3ee'
                : enemy.configId === 'zombie_brute' || enemy.configId === 'zombie_runner'
                  ? '#a3e635'
                  : enemy.configId === 'gargoyle_fiend'
                    ? '#fbbf24'
                    : enemy.configId === 'mecha_scout'
                      ? '#38bdf8'
                      : enemy.configId === 'mecha_tank'
                        ? '#eab308'
                        : '#e2e8f0';
            const slashR = isCustomBoss ? 52 : 28;
            ctx.strokeStyle = slashCol;
            ctx.lineWidth = isCustomBoss ? 5.5 : 3.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(10, isCustomBoss ? -42 : -8, slashR, -0.95, 0.85);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
        ctx.restore();

        topY = isCustomBoss ? drawY - sz + 26 : drawY - enemy.radius - 10;
        bottomY = isCustomBoss ? drawY + 22 : drawY + enemy.radius + 10;
      }
    } else {
      const metrics = this.enemyArt.drawEnemy(ctx, enemy, eAnim, time);
      drawX = metrics.drawX;
      topY = metrics.topY;
      bottomY = metrics.bottomY;
    }

    ctx.save();
    const isBoss = enemy.archetype === 'boss';
    const isCursed = enemy.statusEffects.some((s) => s.type === 'curse');
    const hasSpore = enemy.statusEffects.some((s) => s.type === 'spore');

    if (hasSpore) {
      for (let sp = 0; sp < 3; sp++) {
        const a = time * 3.2 + (sp * Math.PI * 2) / 3;
        const sx = drawX + Math.cos(a) * (enemy.radius + 5);
        const sy = enemy.position.y - 6 + Math.sin(a) * 6;
        ctx.fillStyle = '#84cc16';
        ctx.strokeStyle = '#1a2e05';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (isBoss) {
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.lineWidth = 3.2;
      const bossTag =
        enemy.configId === 'abyssal_archmage'
          ? '👑 마법사 군주'
          : '👑 유령군주';
      ctx.strokeText(bossTag, drawX, bottomY + 12);
      ctx.fillStyle = enemy.configId === 'abyssal_archmage' ? '#f0abfc' : '#5eead4';
      ctx.fillText(bossTag, drawX, bottomY + 12);
    } else if (isCursed) {
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.lineWidth = 2.6;
      ctx.strokeText('☠️저주', drawX, bottomY + 9);
      ctx.fillStyle = '#fed7aa';
      ctx.fillText('☠️저주', drawX, bottomY + 9);
    }

    const barW = isBoss ? 104 : 28;
    const barColor =
      enemy.configId === 'abyssal_archmage'
        ? '#c026d3'
        : isBoss
          ? '#14b8a6'
          : '#ef4444';
    this.drawHealthBar(
      drawX,
      topY - 8,
      barW,
      isBoss ? 9 : 4.5,
      enemy.hp / enemy.maxHp,
      barColor,
    );
    ctx.restore();
    ctx.restore();
  }

  private drawProjectiles(state: GameState): void {
    const ctx = this.ctx;
    for (const p of state.projectiles) {
      const pPos = p.visualPosition ?? p.position;
      const pTargetPos = p.visualTargetPos ?? p.targetPos;
      ctx.save();

      // Smooth fading motion trail
      if (p.trail.length >= 2) {
        for (let i = 1; i < p.trail.length; i++) {
          const ratio = i / p.trail.length;
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          if (p.kind === 'du_bullet') {
            ctx.strokeStyle = '#bef264';
            ctx.globalAlpha = ratio * 0.88;
            ctx.lineWidth = 4.6 * ratio;
          } else if (p.kind === 'bullet') {
            // Subtle pale gunpowder smoke wake behind rifle bullet (not a laser!)
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
            ctx.globalAlpha = ratio * 0.38;
            ctx.lineWidth = 2.0 * ratio;
          } else if (p.kind === 'beam') {
            ctx.strokeStyle = '#e879f9';
            ctx.globalAlpha = ratio * 0.65;
            ctx.lineWidth = 5.4 * ratio;
          } else {
            ctx.strokeStyle = p.kind === 'shell' ? '#fb923c' : p.color;
            ctx.globalAlpha = ratio * (p.kind === 'shell' ? 0.6 : 0.78);
            ctx.lineWidth = (p.kind === 'shell' || p.kind === 'missile' ? 6 : 3.2) * ratio;
          }
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      if (p.kind === 'beam') {
        // Arcane Wizard Photon Cannon Energy Orb (replaces straight beam)
        const pulse = 0.88 + Math.sin(state.elapsedTime * 28 + p.elapsed * 20) * 0.12;
        ctx.translate(pPos.x, pPos.y);

        // Outer violet-magenta plasma aura
        const outerG = ctx.createRadialGradient(0, 0, 2, 0, 0, 17 * pulse);
        outerG.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
        outerG.addColorStop(0.45, 'rgba(217, 70, 239, 0.65)');
        outerG.addColorStop(1, 'rgba(147, 51, 234, 0)');
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // 4 swirling photon plasma wisps orbiting the core
        const spin = state.elapsedTime * 11 + p.elapsed * 8;
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.1;
        for (let k = 0; k < 4; k++) {
          const a = spin + (k * Math.PI) / 2;
          const wx = Math.cos(a) * 7.5;
          const wy = Math.sin(a) * 7.5;
          ctx.beginPath();
          ctx.arc(wx, wy, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Crisp photon core orb
        ctx.fillStyle = '#f0abfc';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-1, -1, 3.1 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'du_bullet') {
        // Depleted Uranium Sniper Bullet: sleek rifle slug in radioactive lime-emerald color
        const angle = Math.atan2(pTargetPos.y - p.origin.y, pTargetPos.x - p.origin.x);
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);
        ctx.scale(1.32, 1.32);

        // Radioactive lime tail spark
        ctx.fillStyle = 'rgba(163, 230, 53, 0.92)';
        ctx.beginPath();
        ctx.moveTo(-6, -2.2);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-6, 2.2);
        ctx.closePath();
        ctx.fill();

        // Pointed depleted-uranium slug body with crisp dark ink outline
        ctx.fillStyle = '#84cc16';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-6, -2.8);
        ctx.lineTo(2, -2.8);
        ctx.quadraticCurveTo(7.5, -2.2, 10, 0);
        ctx.quadraticCurveTo(7.5, 2.2, 2, 2.8);
        ctx.lineTo(-6, 2.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Specular glint along top edge of bullet
        ctx.fillStyle = '#ecfccb';
        ctx.beginPath();
        ctx.ellipse(1, -1.1, 4.2, 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bullet') {
        // High-velocity metallic brass & copper Sniper Rifle Bullet
        const angle = Math.atan2(pTargetPos.y - p.origin.y, pTargetPos.x - p.origin.x);
        const scale = p.isHeadshot ? 1.25 : 1.05;
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);
        ctx.scale(scale, scale);

        // Hot gunpowder tail spark
        ctx.fillStyle = p.isHeadshot ? 'rgba(254, 240, 138, 0.9)' : 'rgba(251, 146, 60, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-6, -2.2);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-6, 2.2);
        ctx.closePath();
        ctx.fill();

        // Pointed brass/copper rifle slug body with crisp dark ink outline
        ctx.fillStyle = p.isHeadshot ? '#fde047' : '#d97706';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-6, -2.8);
        ctx.lineTo(2, -2.8);
        ctx.quadraticCurveTo(7.5, -2.2, 10, 0);
        ctx.quadraticCurveTo(7.5, 2.2, 2, 2.8);
        ctx.lineTo(-6, 2.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Metallic specular glint along top edge of bullet
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.ellipse(1, -1.1, 4.2, 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'arrow' || (p.kind === 'hero_shot' && p.damageType !== 'magic')) {
        const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
        const angle = Math.atan2(pPos.y - prev.y, pPos.x - prev.x);
        const sc = p.sizeScale ?? 1;
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);
        if (sc !== 1) ctx.scale(sc, sc);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.strokeStyle = p.applyPoison ? '#bbf7d0' : '#fef3c7';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (sc > 1.1) {
          // Emerald wind-fletching feathers for Tempest Volley arrows
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.moveTo(-9, 0);
          ctx.lineTo(-14, -3.5);
          ctx.lineTo(-6, -1);
          ctx.lineTo(-6, 1);
          ctx.lineTo(-14, 3.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = p.applyPoison ? '#86efac' : '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(3, -3.5);
        ctx.lineTo(3, 3.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'chrono_orb') {
        // Chronomancer glowing cyan-gold spacetime orb
        ctx.translate(pPos.x, pPos.y);
        const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
        cg.addColorStop(0, '#ecfeff');
        cg.addColorStop(0.45, 'rgba(34, 211, 238, 0.85)');
        cg.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'inferno_shot') {
        // Inferno Tower blazing incendiary fireball
        ctx.translate(pPos.x, pPos.y);
        const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
        fg.addColorStop(0, '#fef9c3');
        fg.addColorStop(0.4, 'rgba(251, 146, 60, 0.92)');
        fg.addColorStop(0.8, 'rgba(220, 38, 38, 0.55)');
        fg.addColorStop(1, 'rgba(185, 28, 28, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'boulder') {
        if (p.damageType === 'physical') {
          // Catapult heavy grey siege boulder (no dark outline)
          const spin = p.elapsed * 8.5;
          const sc = p.sizeScale ?? 1.25;
          ctx.translate(pPos.x, pPos.y);
          ctx.scale(sc, sc);
          ctx.rotate(spin);
          ctx.fillStyle = '#78716c';
          ctx.beginPath();
          ctx.moveTo(-14, -2);
          ctx.lineTo(-8, -13);
          ctx.lineTo(7, -12);
          ctx.lineTo(15, 1);
          ctx.lineTo(6, 13);
          ctx.lineTo(-9, 11);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#a8a29e';
          ctx.beginPath();
          ctx.moveTo(-9, -8);
          ctx.lineTo(4, -9);
          ctx.lineTo(7, -1);
          ctx.lineTo(-4, 2);
          ctx.closePath();
          ctx.fill();
        } else {
          // Spinning giant obsidian-amethyst Arcane Boulder flying in a parabolic arc!
          const spin = p.elapsed * 9.5;
          ctx.translate(pPos.x, pPos.y);
          // Outer violet mana glow
          const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
          g.addColorStop(0, 'rgba(232, 121, 249, 0.75)');
          g.addColorStop(0.55, 'rgba(147, 51, 234, 0.38)');
          g.addColorStop(1, 'rgba(147, 51, 234, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(spin);
          // Obsidian stone polygon body
          ctx.fillStyle = '#33293e';
          ctx.beginPath();
          ctx.moveTo(-16, -2);
          ctx.lineTo(-9, -15);
          ctx.lineTo(8, -14);
          ctx.lineTo(17, 1);
          ctx.lineTo(7, 15);
          ctx.lineTo(-10, 13);
          ctx.closePath();
          ctx.fill();

          // Protruding bright amethyst crystal spikes
          ctx.fillStyle = '#c084fc';
          for (const [cx, cy, tx, ty] of [
            [-4, -10, -2, -23],
            [8, -6, 20, -14],
            [-6, 8, -17, 16],
          ]) {
            ctx.beginPath();
            ctx.moveTo(cx - 4, cy);
            ctx.lineTo(tx, ty);
            ctx.lineTo(cx + 4, cy + 3);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (p.kind === 'shell') {
        // Heavy angled Big Bertha artillery shell
        const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
        const angle = Math.atan2(pPos.y - prev.y, pPos.x - prev.x);
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);
        ctx.scale(1.32, 1.38);

        // Propellant flame wake
        ctx.fillStyle = 'rgba(251, 146, 60, 0.88)';
        ctx.beginPath();
        ctx.moveTo(-7, -3.2);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-7, 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-7, -1.5);
        ctx.lineTo(-11.5, 0);
        ctx.lineTo(-7, 1.5);
        ctx.closePath();
        ctx.fill();

        // Heavy shaded steel artillery shell casing + ogive nose cone
        const shellG = ctx.createLinearGradient(0, -4.4, 0, 4.4);
        shellG.addColorStop(0, '#64748b');
        shellG.addColorStop(0.45, '#334155');
        shellG.addColorStop(1, '#0f172a');
        ctx.fillStyle = shellG;
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.75;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-7.5, -4.3);
        ctx.lineTo(1.8, -4.3);
        ctx.quadraticCurveTo(7.4, -3.3, 10.2, 0);
        ctx.quadraticCurveTo(7.4, 3.3, 1.8, 4.3);
        ctx.lineTo(-7.5, 4.3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Heavy copper driving band & orange-red fuse tip
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-4.6, -3.8, 2.7, 7.6);
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.moveTo(4.8, -3.0);
        ctx.quadraticCurveTo(8.2, -2.0, 10.2, 0);
        ctx.quadraticCurveTo(8.2, 2.0, 4.8, 3.0);
        ctx.closePath();
        ctx.fill();

        // Top metallic specular highlight
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.beginPath();
        ctx.ellipse(-0.4, -2.0, 4.2, 0.95, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'nuke_missile') {
        // High-craft Tactical Nuclear ICBM Warhead (shaded fuselage, riveted nozzle, hazard band, glowing core & 3D exhaust)
        const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
        const angle = Math.atan2(pPos.y - prev.y, pPos.x - prev.x);
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);
        ctx.scale(1.85, 1.85);

        // Outer lime-amber heat aura
        const auraG = ctx.createRadialGradient(0, 0, 3, 0, 0, 18);
        auraG.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
        auraG.addColorStop(0.6, 'rgba(190, 242, 100, 0.22)');
        auraG.addColorStop(1, 'rgba(190, 242, 100, 0)');
        ctx.fillStyle = auraG;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();

        // 3-layer blazing rocket exhaust plume
        const flameLen = 15 + Math.sin(state.elapsedTime * 60) * 4.5;
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.moveTo(-10, -4.4);
        ctx.lineTo(-10 - flameLen, 0);
        ctx.lineTo(-10, 4.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-10, -2.9);
        ctx.lineTo(-10 - flameLen * 0.72, 0);
        ctx.lineTo(-10, 2.9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(-10, -1.5);
        ctx.lineTo(-10 - flameLen * 0.44, 0);
        ctx.lineTo(-10, 1.5);
        ctx.closePath();
        ctx.fill();

        // Thruster bell nozzle
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-8.5, -2.6);
        ctx.lineTo(-11.2, -3.8);
        ctx.lineTo(-11.2, 3.8);
        ctx.lineTo(-8.5, 2.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Swept crimson-steel stabilizer fins (top & bottom)
        for (const side of [-1, 1]) {
          ctx.fillStyle = side === -1 ? '#dc2626' : '#991b1b';
          ctx.strokeStyle = '#14111a';
          ctx.lineWidth = 1.25;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-8.5, side * 3.4);
          ctx.lineTo(-12.5, side * 8.4);
          ctx.lineTo(-7.2, side * 8.0);
          ctx.lineTo(-3.8, side * 3.6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Cylindrical shaded steel fuselage
        const bodyG = ctx.createLinearGradient(0, -4.2, 0, 4.2);
        bodyG.addColorStop(0, '#64748b');
        bodyG.addColorStop(0.42, '#334155');
        bodyG.addColorStop(1, '#0f172a');
        ctx.fillStyle = bodyG;
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.roundRect(-9, -4.0, 16, 8.0, 1.8);
        ctx.fill();
        ctx.stroke();

        // Yellow-black nuclear hazard stripe band
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-1.5, -3.6, 4.4, 7.2);
        ctx.fillStyle = '#14111a';
        ctx.fillRect(-0.5, -3.6, 1.1, 7.2);
        ctx.fillRect(1.5, -3.6, 1.0, 7.2);

        // Glowing radioactive core viewport
        ctx.fillStyle = '#bef264';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(-5.2, 0, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Curved ogive crimson warhead nose cone with metallic glint
        const noseG = ctx.createLinearGradient(7, -4.0, 7, 4.0);
        noseG.addColorStop(0, '#f87171');
        noseG.addColorStop(0.45, '#dc2626');
        noseG.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = noseG;
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(7, -4.0);
        ctx.quadraticCurveTo(11.8, -3.1, 15.2, 0);
        ctx.quadraticCurveTo(11.8, 3.1, 7, 4.0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Specular highlight along top edge
        ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
        ctx.beginPath();
        ctx.ellipse(1.5, -2.1, 5.2, 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        // Center fin ridge
        ctx.fillStyle = '#b91c1c';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.0;
        ctx.fillRect(-9.2, -0.9, 5.5, 1.8);
        ctx.strokeRect(-9.2, -0.9, 5.5, 1.8);
      } else if (p.kind === 'missile') {
        // Sleek Big Bertha Anti-Air Homing Rocket with Jet Thruster Flame!
        const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
        const angle = Math.atan2(pPos.y - prev.y, pPos.x - prev.x);
        ctx.translate(pPos.x, pPos.y);
        ctx.rotate(angle);

        // Jet flame plume behind missile
        const flameLen = 10 + Math.sin(state.elapsedTime * 55) * 4;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-7, -3.2);
        ctx.lineTo(-7 - flameLen, 0);
        ctx.lineTo(-7, 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-7, -1.8);
        ctx.lineTo(-7 - flameLen * 0.6, 0);
        ctx.lineTo(-7, 1.8);
        ctx.closePath();
        ctx.fill();

        // Red tail stabilizer fins
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-7, -2.5);
        ctx.lineTo(-10, -7);
        ctx.lineTo(-3, -2.5);
        ctx.moveTo(-7, 2.5);
        ctx.lineTo(-10, 7);
        ctx.lineTo(-3, 2.5);
        ctx.fill();
        ctx.stroke();

        // Metallic rocket fuselage
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(-7, -3.4, 13, 6.8, 2);
        ctx.fill();
        ctx.stroke();

        // Crimson nosecone warhead
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(6, -3.4);
        ctx.lineTo(13, 0);
        ctx.lineTo(6, 3.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'axe') {
        // Spinning Barbarian Throwing Axe
        ctx.translate(pPos.x, pPos.y);
        const spin = performance.now() * 0.018 + (pPos.x + pPos.y) * 0.04;
        ctx.rotate(spin);

        // Motion blur arc
        ctx.strokeStyle = 'rgba(252, 165, 165, 0.42)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 10.5, 0, Math.PI * 1.1);
        ctx.stroke();

        // Wooden axe haft
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-2, -10, 4, 20, 1.5);
        ctx.fill();
        ctx.stroke();

        // Steel axe blade (curved crescent head)
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(1.5, -8.5);
        ctx.quadraticCurveTo(11, -9.5, 11.5, -2.5);
        ctx.quadraticCurveTo(10, 3.5, 1.5, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sharp gleaming blade edge
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(9.2, -7.5);
        ctx.quadraticCurveTo(11.4, -3.0, 9.0, 1.6);
        ctx.stroke();

        // Barbarian crimson pommel/collar accent
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-2.4, -3.5, 4.8, 3);
      } else {
        // Glowing magic bolt
        ctx.fillStyle = 'rgba(216, 180, 254, 0.4)';
        ctx.beginPath();
        ctx.arc(pPos.x, pPos.y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pPos.x, pPos.y, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pPos.x, pPos.y, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawEffects(state: GameState): void {
    const ctx = this.ctx;
    for (const fx of state.effects) {
      const progress = fx.elapsed / fx.duration;
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (fx.kind === 'lightning_chain' && fx.points && fx.points.length >= 2) {
        // Multi-layer freshly jagged Chain Lightning every frame!
        const jagged: Vec2[] = [];
        for (let i = 0; i < fx.points.length - 1; i++) {
          const a = fx.points[i];
          const b = fx.points[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const segs = 6;
          for (let s = 0; s < segs; s++) {
            const t = s / segs;
            const jitter = s === 0 ? 0 : (Math.random() - 0.5) * 22;
            jagged.push({
              x: a.x + dx * t + nx * jitter,
              y: a.y + dy * t + ny * jitter,
            });
          }
        }
        jagged.push(fx.points[fx.points.length - 1]);

        const traceJagged = () => {
          ctx.beginPath();
          jagged.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
        };

        // Layer 1: Wide electric glow aura
        traceJagged();
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = alpha * 0.45;
        ctx.lineWidth = 12;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Layer 2: Bright cyan/violet bolt
        traceJagged();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 5.5;
        ctx.stroke();

        // Layer 3: Razor-sharp pure white electric core
        traceJagged();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Bright electric impact flares at each hit enemy node
        for (let i = 1; i < fx.points.length; i++) {
          const pt = fx.points[i];
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 13 * (0.6 + 0.5 * (1 - progress)), 0, Math.PI * 2);
          ctx.fillStyle = fx.color;
          ctx.globalAlpha = alpha * 0.45;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.9;
          ctx.fill();
        }
      } else if (fx.kind === 'explosion') {
        const r = fx.radius * (0.4 + 0.6 * progress);
        const fade = Math.max(0, 1 - progress);
        ctx.save();
        ctx.translate(fx.position.x, fx.position.y);
        ctx.scale(1, 0.62);
        const expGrad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
        expGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.52 * fade).toFixed(3)})`);
        expGrad.addColorStop(0.55, `rgba(251, 146, 60, ${(0.38 * fade).toFixed(3)})`);
        expGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = expGrad;
        ctx.fill();
        ctx.restore();
      } else if (fx.kind === 'heal') {
        const cx = fx.position.x;
        const cy = fx.position.y;
        const ease = 1 - Math.pow(1 - progress, 2.2);
        const fade = progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1;
        if (fx.color === '#60a5fa') {
          // Baldur Sacred Bastion: 6 golden-sapphire paladin shields rising around the perimeter (no rings/outlines)
          const rx = fx.radius * (0.28 + 0.72 * ease);
          const ry = rx * 0.58;
          ctx.save();
          ctx.globalAlpha = fade;
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2 + progress * 0.45;
            const px = cx + Math.cos(ang) * rx * 0.94;
            const py = cy + Math.sin(ang) * ry * 0.94 - Math.sin(Math.min(1, progress * 1.1) * Math.PI) * 14;
            ctx.save();
            ctx.translate(px, py);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(96, 165, 250, 0.85)' : 'rgba(250, 204, 21, 0.85)';
            ctx.beginPath();
            ctx.moveTo(-7, -10);
            ctx.lineTo(7, -10);
            ctx.lineTo(7, 2);
            ctx.lineTo(0, 10);
            ctx.lineTo(-7, 2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        } else {
          const r = fx.radius * (0.35 + 0.65 * ease);
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
          ctx.fill();
        }
      } else if (fx.kind === 'frost_burst') {
        const r = fx.radius * (0.3 + 0.7 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
        ctx.fill();
      } else if (fx.kind === 'horn_wave') {
        // Baldur Lv.50 Sacred Bastion: 12 golden-sapphire crest shards (no rings/outlines)
        const cx = fx.position.x;
        const cy = fx.position.y;
        const ease = 1 - Math.pow(1 - progress, 2.2);
        const rx = fx.radius * (0.18 + 0.82 * ease);
        const ry = rx * 0.58;
        const fade = Math.max(0, 1 - progress * 0.9);
        ctx.save();
        ctx.globalAlpha = fade;
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + 0.1;
          const sx = cx + Math.cos(ang) * rx;
          const sy = cy + Math.sin(ang) * ry;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);
          ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#93c5fd';
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(0, -4);
          ctx.lineTo(-5, 0);
          ctx.lineTo(0, 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'summon_burst') {
        const r = fx.radius * (0.35 + 0.65 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(167, 139, 250, 0.32)';
        ctx.fill();
      } else if (fx.kind === 'fire_wave') {
        const ease = 1 - Math.pow(1 - progress, 2.1);
        const r = 18 + (fx.radius - 18) * ease;
        const fade = progress < 0.72 ? 1 : Math.max(0, 1 - (progress - 0.72) / 0.28);
        const cx = fx.position.x;
        const cy = fx.position.y;
        const tilt = 0.62;

        ctx.save();
        // 1. Perspective-tilted expanding radial scorching heat-wave band + 2 inner ripple ellipses
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, tilt);
        const innerR = Math.max(0, r * 0.34);
        const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, r);
        grad.addColorStop(0, 'rgba(251, 146, 60, 0)');
        grad.addColorStop(0.45, `rgba(234, 88, 12, ${(0.08 * fade).toFixed(3)})`);
        grad.addColorStop(0.76, `rgba(220, 38, 38, ${(0.15 * fade).toFixed(3)})`);
        grad.addColorStop(0.92, `rgba(251, 146, 60, ${(0.2 * fade).toFixed(3)})`);
        grad.addColorStop(0.97, `rgba(253, 224, 71, ${(0.22 * fade).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // 2 inner trailing scorching ripple ellipses
        if (r > 48) {
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.22 * fade).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        if (r > 88) {
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 146, 60, ${(0.15 * fade).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();

        // 2. 16 soft trailing heat-smoke puffs drifting up behind the wave front
        const smokeCount = 16;
        for (let s = 0; s < smokeCount; s++) {
          const sa = (s / smokeCount) * Math.PI * 2 + progress * 0.25 + Math.sin(s * 2.1) * 0.08;
          const srDist = r * (0.76 + (s % 3) * 0.07);
          const sx = cx + Math.cos(sa) * srDist;
          const sy = cy + Math.sin(sa) * srDist * tilt - 8 - progress * (18 + (s % 4) * 6);
          const sRad = (16 + (s % 3) * 8) * (0.7 + progress * 0.55);
          const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sRad);
          sg.addColorStop(0, `rgba(68, 28, 20, ${(0.22 * fade).toFixed(3)})`);
          sg.addColorStop(0.55, `rgba(124, 45, 18, ${(0.12 * fade).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(67, 20, 7, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sx, sy, sRad, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. 28 upright 2.5D licking flame tongues curving upward around the elliptical perimeter
        const flameCount = 28;
        for (let i = 0; i < flameCount; i++) {
          const a = (i / flameCount) * Math.PI * 2 + progress * 0.32;
          const fxBaseX = cx + Math.cos(a) * r * 0.96;
          const fxBaseY = cy + Math.sin(a) * r * 0.96 * tilt;
          const flicker = 0.72 + 0.38 * Math.sin(progress * 22 + i * 1.9);
          const fh = (22 + (i % 4) * 9) * flicker * (0.68 + 0.32 * fade);
          const fw = (7.5 + (i % 3) * 2.8) * (0.8 + 0.2 * fade);
          const sway = Math.sin(progress * 15 + i * 2.7) * 7 + Math.cos(a) * 5;

          const fg = ctx.createLinearGradient(fxBaseX, fxBaseY, fxBaseX + sway, fxBaseY - fh);
          fg.addColorStop(0, `rgba(220, 38, 38, ${(0.48 * fade).toFixed(3)})`);
          fg.addColorStop(0.42, `rgba(249, 115, 22, ${(0.5 * fade).toFixed(3)})`);
          fg.addColorStop(0.82, `rgba(253, 224, 71, ${(0.42 * fade).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(254, 249, 195, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(fxBaseX - fw, fxBaseY + 2);
          ctx.quadraticCurveTo(fxBaseX - fw * 0.8 + sway * 0.35, fxBaseY - fh * 0.55, fxBaseX + sway, fxBaseY - fh);
          ctx.quadraticCurveTo(fxBaseX + fw * 0.8 + sway * 0.35, fxBaseY - fh * 0.55, fxBaseX + fw, fxBaseY + 2);
          ctx.closePath();
          ctx.fill();

          // Softened warm-gold core flame tongue
          ctx.fillStyle = `rgba(253, 224, 71, ${(0.32 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(fxBaseX - fw * 0.42, fxBaseY + 1);
          ctx.quadraticCurveTo(fxBaseX + sway * 0.25, fxBaseY - fh * 0.36, fxBaseX + sway * 0.65, fxBaseY - fh * 0.62);
          ctx.quadraticCurveTo(fxBaseX + fw * 0.42 + sway * 0.25, fxBaseY - fh * 0.32, fxBaseX + fw * 0.42, fxBaseY + 1);
          ctx.closePath();
          ctx.fill();
        }

        // 4. 24 rising bright yellow/orange ember sparks
        for (let e = 0; e < 24; e++) {
          const ep = (progress * 1.35 + (e * 0.19) % 1) % 1;
          const ea = (e / 24) * Math.PI * 2 + progress * 0.55;
          const erDist = r * (0.42 + ((e * 0.29) % 0.62));
          const ex = cx + Math.cos(ea) * erDist + Math.sin(ep * 8 + e) * 6;
          const ey = cy + Math.sin(ea) * erDist * tilt - ep * (38 + (e % 4) * 14);
          const eRad = (1.8 + (e % 3) * 0.9) * (1 - ep * 0.45);
          ctx.fillStyle = e % 2 === 0
            ? `rgba(254, 240, 138, ${(0.95 * fade * Math.sin(ep * Math.PI)).toFixed(3)})`
            : `rgba(251, 146, 60, ${(0.9 * fade * Math.sin(ep * Math.PI)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ex, ey, eRad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 'slash_wave' && fx.endPosition) {
        // Kai Slash Wave: Travelling Horizontal Twin-Blade X-Cross Crescent Wave!
        const dx = fx.endPosition.x - fx.position.x;
        const dy = fx.endPosition.y - fx.position.y;
        const ang = Math.atan2(dy, dx);
        const flyP = Math.min(1, progress / 0.72);
        const easeFly = 1 - Math.pow(1 - flyP, 2.0);
        const curX = fx.position.x + dx * easeFly;
        const curY = fx.position.y + dy * easeFly;
        const fade = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

        ctx.save();
        ctx.translate(curX, curY);
        ctx.rotate(ang);
        ctx.globalAlpha = fade;

        // Twin intersecting horizontal crescent shockwaves forming an X-blade wave
        for (const tilt of [-0.28, 0.28]) {
          ctx.save();
          ctx.rotate(tilt);
          ctx.scale(0.55, 1);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 9.5 * (1 - progress * 0.35);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(-8, 0, fx.radius * 0.92, -Math.PI * 0.44, Math.PI * 0.44);
          ctx.stroke();

          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3.8 * (1 - progress * 0.3);
          ctx.beginPath();
          ctx.arc(-4, 0, fx.radius * 0.88, -Math.PI * 0.38, Math.PI * 0.38);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'nuke_explosion') {
        // Detailed Cinematic 3-Tier Nuclear Detonation:
        // Tier 1 (0..120): 1,000,000 Direct Hit | Tier 2 (120..260): 200,000 Blast Storm | Tier 3 (260..400): 100,000 Shockwave
        const { x, y } = fx.position;
        const alpha = progress < 0.68 ? 1 : Math.max(0, 1 - (progress - 0.68) / 0.32);
        const riseEase = 1 - Math.pow(1 - Math.min(1, progress / 0.55), 3);
        const tilt = 0.54;
        const tier1Max = Math.min(120, fx.radius * 0.3);
        const tier2Max = Math.min(260, fx.radius * 0.65);
        const tier3Max = fx.radius; // 400
        const r1 = tier1Max * Math.min(1, 0.32 + Math.sin(Math.min(1, progress / 0.24) * Math.PI * 0.5) * 0.68);
        const r2 = tier2Max * Math.min(1, 0.18 + Math.sin(Math.min(1, progress / 0.38) * Math.PI * 0.5) * 0.82);
        const r3 = 32 + Math.sin(Math.min(1, progress / 0.52) * Math.PI * 0.5) * (tier3Max - 32);
        const t = fx.elapsed;

        ctx.save();

        // 1. 3-Tier 2.5D Elliptical Blast Zones & Molten Ground Crater (0..120 / 120..260 / 260..400)
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, tilt);

        // Tier 3 (260..400): Supersonic Pressure Vapor Dome
        const outerA = alpha * Math.max(0, 0.88 - progress * 0.52);
        const domeG = ctx.createRadialGradient(0, 0, Math.max(10, r2 * 0.92), 0, 0, r3);
        domeG.addColorStop(0, 'rgba(251, 146, 60, 0)');
        domeG.addColorStop(0.55, `rgba(163, 230, 53, ${(outerA * 0.12).toFixed(3)})`);
        domeG.addColorStop(0.86, `rgba(251, 146, 60, ${(outerA * 0.2).toFixed(3)})`);
        domeG.addColorStop(1, `rgba(255, 255, 255, ${(outerA * 0.36).toFixed(3)})`);
        ctx.fillStyle = domeG;
        ctx.beginPath();
        ctx.arc(0, 0, r3, 0, Math.PI * 2);
        ctx.fill();

        // Tier 3 Mach Front Rim (r = 400)
        ctx.strokeStyle = `rgba(255, 255, 255, ${outerA.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, 8.5 * (1 - progress * 0.68));
        ctx.beginPath();
        ctx.arc(0, 0, r3, 0, Math.PI * 2);
        ctx.stroke();

        // Tier 3 Radioactive Fallout Boundary (r = 400)
        ctx.setLineDash([14, 9]);
        ctx.strokeStyle = `rgba(163, 230, 53, ${(alpha * 0.52 * Math.min(1, progress * 2.4)).toFixed(3)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, r3 * 0.97, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tier 2 (120..260): Blazing Thermal Blast Storm Zone
        const midA = alpha * Math.max(0, 0.92 - progress * 0.45);
        const midG = ctx.createRadialGradient(0, 0, Math.max(8, r1 * 0.75), 0, 0, r2);
        midG.addColorStop(0, `rgba(239, 68, 68, ${(midA * 0.34).toFixed(3)})`);
        midG.addColorStop(0.65, `rgba(249, 115, 22, ${(midA * 0.28).toFixed(3)})`);
        midG.addColorStop(0.92, `rgba(251, 146, 60, ${(midA * 0.42).toFixed(3)})`);
        midG.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = midG;
        ctx.beginPath();
        ctx.arc(0, 0, r2, 0, Math.PI * 2);
        ctx.fill();

        // Tier 2 Thermal Shockwave Rim (r = 260)
        ctx.strokeStyle = `rgba(249, 115, 22, ${(midA * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, 6.2 * (1 - progress * 0.52));
        ctx.beginPath();
        ctx.arc(0, 0, r2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 215, 170, ${(midA * 0.65).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // Tier 1 (0..120): White-Hot Direct-Hit Ground Crater & Molten Core
        const coreA = alpha * 0.94;
        const craterG = ctx.createRadialGradient(0, 0, 2, 0, 0, r1);
        craterG.addColorStop(0, `rgba(255, 255, 255, ${(coreA * Math.max(0.2, 1 - progress * 0.65)).toFixed(3)})`);
        craterG.addColorStop(0.28, `rgba(254, 240, 138, ${(coreA * Math.max(0.2, 0.95 - progress * 0.55)).toFixed(3)})`);
        craterG.addColorStop(0.58, `rgba(234, 88, 12, ${(coreA * Math.max(0.18, 0.78 - progress * 0.42)).toFixed(3)})`);
        craterG.addColorStop(0.84, `rgba(28, 25, 23, ${(coreA * 0.82).toFixed(3)})`);
        craterG.addColorStop(1, 'rgba(28, 25, 23, 0)');
        ctx.fillStyle = craterG;
        ctx.beginPath();
        ctx.arc(0, 0, r1, 0, Math.PI * 2);
        ctx.fill();

        // Tier 1 Direct-Hit Mach Boundary Ring (r = 120)
        ctx.strokeStyle = `rgba(254, 240, 138, ${(alpha * Math.max(0.22, 0.95 - progress * 0.48)).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, 5.2 * (1 - progress * 0.45));
        ctx.beginPath();
        ctx.arc(0, 0, r1 * 0.96, 0, Math.PI * 2);
        ctx.stroke();

        // 12 Radiating Molten Ground Fissures Inside Core Tier (0..120)
        ctx.strokeStyle = `rgba(251, 146, 60, ${(alpha * Math.max(0, 0.78 - progress * 0.5)).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        for (let i = 0; i < 12; i++) {
          const fa = (i / 12) * Math.PI * 2 + 0.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(fa) * r1 * 0.22, Math.sin(fa) * r1 * 0.22);
          ctx.lineTo(Math.cos(fa + 0.08) * r1 * 0.58, Math.sin(fa + 0.08) * r1 * 0.58);
          ctx.lineTo(Math.cos(fa - 0.05) * r1 * 0.94, Math.sin(fa - 0.05) * r1 * 0.94);
          ctx.stroke();
        }
        ctx.restore();

        // 2. Subtle Precision Tier Callout Badges along Blast Rim (first 75% of animation)
        if (progress < 0.75) {
          const tagAlpha = alpha * Math.sin(Math.min(1, progress / 0.75) * Math.PI);
          ctx.save();
          ctx.globalAlpha = tagAlpha * 0.92;
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(10, 12, 16, 0.9)';
          const tierTags: Array<[number, string, string]> = [
            [r1, '☢️직격 100만', '#fef08a'],
            [r2, '폭풍 20만', '#fdba74'],
            [r3, '충격 10만', '#d9f99d'],
          ];
          for (const [tr, label, col] of tierTags) {
            const ty = y + tr * tilt + 2;
            ctx.strokeText(label, x, ty);
            ctx.fillStyle = col;
            ctx.fillText(label, x, ty);
          }
          ctx.restore();
        }

        // 3. Expanding Base Surge Dust Skirt
        const skirtR = 28 + riseEase * 76;
        ctx.save();
        ctx.globalAlpha = alpha * 0.88;
        for (let i = 0; i < 12; i++) {
          const sa = (i / 12) * Math.PI * 2 + (i % 2) * 0.18;
          const sx = x + Math.cos(sa) * skirtR * 0.82;
          const sy = y + 4 + Math.sin(sa) * skirtR * 0.36;
          const pr = (16 + riseEase * 22) * (0.8 + (i % 3) * 0.14);
          const pg = ctx.createRadialGradient(sx, sy - pr * 0.25, 2, sx, sy, pr);
          pg.addColorStop(0, progress < 0.35 ? 'rgba(254, 215, 170, 0.85)' : 'rgba(168, 162, 158, 0.72)');
          pg.addColorStop(0.55, 'rgba(87, 83, 78, 0.65)');
          pg.addColorStop(1, 'rgba(41, 37, 36, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(sx, sy, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 4. Flying Incandescent Debris Arcs
        if (progress < 0.78) {
          ctx.save();
          const dp = progress / 0.78;
          ctx.globalAlpha = (1 - dp) * 0.9;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2 + 0.4;
            const speed = 110 + (i % 4) * 42;
            const dx = Math.cos(ang) * speed * dp * 1.15;
            const dy = Math.sin(ang) * speed * dp * 0.48 - (145 * dp - 165 * dp * dp);
            const px = x + dx;
            const py = y + dy;
            ctx.strokeStyle = i % 3 === 0 ? '#fef08a' : '#fb923c';
            ctx.lineWidth = 2.4 * (1 - dp * 0.5);
            ctx.beginPath();
            ctx.moveTo(px - dx * 0.12, py - dy * 0.08 + 4);
            ctx.lineTo(px, py);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 5. Towering Swirling Stem Column
        const stemH = 28 + riseEase * 142;
        const capR = 30 + riseEase * 84;
        const stemWBase = 26 + riseEase * 14;
        const stemWTop = 18 + riseEase * 16;

        ctx.save();
        ctx.globalAlpha = alpha * 0.95;

        // Outer dark smoke sheath
        const outerStemG = ctx.createLinearGradient(x - stemWBase, y, x + stemWBase, y - stemH);
        outerStemG.addColorStop(0, '#44403c');
        outerStemG.addColorStop(0.45, '#57534e');
        outerStemG.addColorStop(0.85, '#7c2d12');
        outerStemG.addColorStop(1, '#292524');
        ctx.fillStyle = outerStemG;
        ctx.beginPath();
        ctx.moveTo(x - stemWBase * 1.25, y + 6);
        ctx.bezierCurveTo(
          x - stemWBase * 0.55,
          y - stemH * 0.34,
          x - stemWTop * 0.95,
          y - stemH * 0.72,
          x - stemWTop * 1.15,
          y - stemH + 14,
        );
        ctx.lineTo(x + stemWTop * 1.15, y - stemH + 14);
        ctx.bezierCurveTo(
          x + stemWTop * 0.95,
          y - stemH * 0.72,
          x + stemWBase * 0.55,
          y - stemH * 0.34,
          x + stemWBase * 1.25,
          y + 6,
        );
        ctx.closePath();
        ctx.fill();

        // Inner fiery thermal column
        const coreStemG = ctx.createLinearGradient(x, y + 2, x, y - stemH);
        coreStemG.addColorStop(0, '#fef08a');
        coreStemG.addColorStop(0.28, '#f97316');
        coreStemG.addColorStop(0.68, '#dc2626');
        coreStemG.addColorStop(1, '#fef9c3');
        ctx.fillStyle = coreStemG;
        ctx.beginPath();
        ctx.moveTo(x - stemWBase * 0.65, y + 4);
        ctx.quadraticCurveTo(
          x - stemWBase * 0.25 + Math.sin(t * 7) * 3,
          y - stemH * 0.5,
          x - stemWTop * 0.68,
          y - stemH + 10,
        );
        ctx.lineTo(x + stemWTop * 0.68, y - stemH + 10);
        ctx.quadraticCurveTo(
          x + stemWBase * 0.25 - Math.sin(t * 7) * 3,
          y - stemH * 0.5,
          x + stemWBase * 0.65,
          y + 4,
        );
        ctx.closePath();
        ctx.fill();

        // Turbulent smoke puffs climbing the stem
        for (let i = 0; i < 6; i++) {
          const frac = ((i / 6) + progress * 0.65) % 1;
          const py = y - frac * (stemH - 18);
          const sway = Math.sin(i * 2.1 + t * 4) * (stemWTop * 0.6);
          const pr = 11 + Math.sin(frac * Math.PI) * 14;
          const pg = ctx.createRadialGradient(x + sway, py - 2, 2, x + sway, py, pr);
          pg.addColorStop(0, 'rgba(253, 186, 116, 0.55)');
          pg.addColorStop(0.6, 'rgba(68, 64, 60, 0.52)');
          pg.addColorStop(1, 'rgba(28, 25, 23, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(x + sway, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 6. Wilson Condensation Collar Rings around the Stem
        if (progress > 0.14 && progress < 0.88) {
          ctx.save();
          const cp = (progress - 0.14) / 0.74;
          const ringA = Math.sin(cp * Math.PI) * 0.78 * alpha;
          const collarY1 = y - stemH * 0.48;
          const collarR1 = 36 + cp * 58;
          ctx.strokeStyle = `rgba(241, 245, 249, ${ringA})`;
          ctx.lineWidth = Math.max(2, 11 * (1 - cp * 0.65));
          ctx.beginPath();
          ctx.ellipse(x, collarY1, collarR1, collarR1 * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();

          const collarY2 = y - stemH * 0.72;
          const collarR2 = 28 + cp * 46;
          ctx.strokeStyle = `rgba(254, 243, 199, ${ringA * 0.8})`;
          ctx.lineWidth = Math.max(1.5, 7 * (1 - cp * 0.6));
          ctx.beginPath();
          ctx.ellipse(x, collarY2, collarR2, collarR2 * 0.26, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 7. Volumetric Multi-Lobed Rolling Mushroom Cap
        const capY = y - stemH - 6;
        ctx.save();
        ctx.globalAlpha = alpha * 0.96;

        // 7a. Under-cap glowing fission shadow bed
        const underG = ctx.createRadialGradient(x, capY + capR * 0.22, 6, x, capY + capR * 0.08, capR * 1.25);
        underG.addColorStop(0, '#fef9c3');
        underG.addColorStop(0.35, '#fb923c');
        underG.addColorStop(0.7, '#991b1b');
        underG.addColorStop(1, 'rgba(69, 10, 10, 0)');
        ctx.fillStyle = underG;
        ctx.beginPath();
        ctx.ellipse(x, capY + 6, capR * 1.32, capR * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();

        // 7b. Dark billowing outer soot lobes
        const outerLobes = [
          { ox: -0.92, oy: 0.06, r: 0.44 },
          { ox: 0.92, oy: 0.06, r: 0.44 },
          { ox: -0.68, oy: -0.22, r: 0.5 },
          { ox: 0.68, oy: -0.22, r: 0.5 },
          { ox: -0.3, oy: -0.44, r: 0.54 },
          { ox: 0.3, oy: -0.44, r: 0.54 },
          { ox: 0, oy: -0.52, r: 0.58 },
        ];
        for (const l of outerLobes) {
          const lx = x + l.ox * capR;
          const ly = capY + l.oy * capR;
          const lr = l.r * capR;
          const lg = ctx.createRadialGradient(lx, ly + lr * 0.32, lr * 0.1, lx, ly, lr);
          lg.addColorStop(0, '#f97316');
          lg.addColorStop(0.42, '#9a3412');
          lg.addColorStop(0.76, '#44403c');
          lg.addColorStop(1, 'rgba(28, 25, 23, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
        }

        // 7c. Glowing molten orange/gold rolling inner lobes (simulates internal roiling)
        const innerLobes = [
          { ox: -0.55, oy: 0.12, r: 0.38 },
          { ox: 0.55, oy: 0.12, r: 0.38 },
          { ox: -0.26, oy: -0.1, r: 0.42 },
          { ox: 0.26, oy: -0.1, r: 0.42 },
          { ox: 0, oy: -0.22, r: 0.48 },
        ];
        for (const l of innerLobes) {
          const pulse = 1 + Math.sin(t * 9 + l.ox * 5) * 0.05;
          const lx = x + l.ox * capR;
          const ly = capY + l.oy * capR;
          const lr = l.r * capR * pulse;
          const lg = ctx.createRadialGradient(lx, ly + lr * 0.2, 2, lx, ly, lr);
          lg.addColorStop(0, '#fef9c3');
          lg.addColorStop(0.38, '#facc15');
          lg.addColorStop(0.72, 'rgba(234, 88, 12, 0.8)');
          lg.addColorStop(1, 'rgba(153, 27, 27, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
        }

        // 7d. Upper crisp cloud-cap rim light
        ctx.strokeStyle = `rgba(254, 243, 199, ${0.42 * (1 - progress * 0.5)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(x, capY - capR * 0.18, capR * 0.72, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // 7e. Subtle radioactive fallout shimmer motes around cap
        if (progress > 0.28) {
          const mp = (progress - 0.28) / 0.72;
          for (let i = 0; i < 10; i++) {
            const ma = (i / 10) * Math.PI * 2 + mp * 0.6;
            const mr = capR * (0.9 + mp * 0.7);
            const mx = x + Math.cos(ma) * mr;
            const my = capY + Math.sin(ma) * mr * 0.48;
            ctx.fillStyle = `rgba(190, 242, 100, ${(1 - mp) * 0.7})`;
            ctx.beginPath();
            ctx.arc(mx, my, 2.2 + (i % 3), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // 8. Initial Blinding Double-Flash Thermal Ignition
        if (progress < 0.24) {
          const fp = 1 - progress / 0.24;
          const flashR = 95 + progress * 560;
          const fg = ctx.createRadialGradient(x, y - 24, 10, x, y - 24, flashR);
          fg.addColorStop(0, `rgba(255, 255, 255, ${fp * 0.96})`);
          fg.addColorStop(0.35, `rgba(254, 249, 195, ${fp * 0.72})`);
          fg.addColorStop(0.7, `rgba(251, 146, 60, ${fp * 0.35})`);
          fg.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(x, y - 24, flashR, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      } else if (fx.kind === 'tsar_bomba_blast') {
        // Tsar Bomba: vertical drop (0.00-0.25) -> full-map outline-free thermonuclear detonation (0.25-1.00)
        const cx = fx.position.x;
        const cy = fx.position.y;
        const maxR = Math.max(fx.radius, 950);
        const dropSplit = 0.25;

        ctx.save();

        if (progress < dropSplit) {
          const dropP = Math.max(0, Math.min(1, progress / dropSplit));
          const easeDrop = dropP * dropP;
          const startY = -180;
          const bombY = startY + (cy - startY) * easeDrop;
          const drawH = 210;
          const drawW = Math.round(drawH * (119 / 320));

          // Ground-zero expanding shadow & soft amber target glow (no outlines)
          const glowR = 26 + easeDrop * 120;
          const glowGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
          glowGrad.addColorStop(0, `rgba(254, 240, 138, ${0.15 + easeDrop * 0.45})`);
          glowGrad.addColorStop(0.55, `rgba(239, 68, 68, ${0.12 + easeDrop * 0.28})`);
          glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, 0.56);
          ctx.fillStyle = glowGrad;
          ctx.beginPath();
          ctx.arc(0, 0, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          const shadowR = 18 + easeDrop * 44;
          ctx.save();
          ctx.translate(cx, cy + 4);
          ctx.scale(1, 0.42);
          ctx.fillStyle = `rgba(15, 23, 42, ${0.18 + easeDrop * 0.44})`;
          ctx.beginPath();
          ctx.arc(0, 0, shadowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Vertical reentry plasma trail straight behind tail fin
          const tailY = bombY - drawH * 0.72;
          const trailH = 120 + easeDrop * 260;
          const trailGrad = ctx.createLinearGradient(cx, tailY, cx, tailY - trailH);
          trailGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
          trailGrad.addColorStop(0.28, 'rgba(253, 224, 71, 0.52)');
          trailGrad.addColorStop(0.65, 'rgba(249, 115, 22, 0.26)');
          trailGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = trailGrad;
          ctx.beginPath();
          ctx.moveTo(cx - drawW * 0.36, tailY);
          ctx.lineTo(cx + drawW * 0.36, tailY);
          ctx.lineTo(cx + drawW * 0.08, tailY - trailH);
          ctx.lineTo(cx - drawW * 0.08, tailY - trailH);
          ctx.closePath();
          ctx.fill();

          // Falling Tsar Bomba PNG sprite (tip aimed straight down at bombY)
          if (this.tsarBombaImg.complete && this.tsarBombaImg.naturalWidth > 0) {
            ctx.drawImage(this.tsarBombaImg, cx - drawW / 2, bombY - drawH, drawW, drawH);
          } else {
            // Fallback silhouette if image is still loading
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.ellipse(cx, bombY - drawH * 0.42, drawW * 0.42, drawH * 0.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(cx, bombY - 12, drawW * 0.28, 0, Math.PI * 2);
            ctx.fill();
          }

          // Hot atmospheric compression shimmer around nose cone
          const noseGlow = ctx.createRadialGradient(cx, bombY - 8, 2, cx, bombY - 8, drawW * 0.9);
          noseGlow.addColorStop(0, `rgba(255, 255, 255, ${0.4 + easeDrop * 0.45})`);
          noseGlow.addColorStop(0.5, `rgba(251, 146, 60, ${0.22 + easeDrop * 0.3})`);
          noseGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = noseGlow;
          ctx.beginPath();
          ctx.arc(cx, bombY - 8, drawW * 0.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
          return;
        }

        const blastP = Math.max(0, Math.min(1, (progress - dropSplit) / (1 - dropSplit)));
        const fade = blastP < 0.72 ? 1 : Math.max(0, 1 - (blastP - 0.72) / 0.28);

        // Phase 1: Full-screen blinding thermonuclear ignition flash
        if (blastP < 0.34) {
          const flashP = blastP / 0.34;
          const flashAlpha =
            blastP < 0.05 ? (blastP / 0.05) * 0.9 : Math.max(0, (1 - flashP) * 0.9);
          const flashGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR * 1.15);
          flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
          flashGrad.addColorStop(0.35, `rgba(254, 249, 195, ${flashAlpha * 0.85})`);
          flashGrad.addColorStop(0.7, `rgba(251, 146, 60, ${flashAlpha * 0.55})`);
          flashGrad.addColorStop(1, `rgba(153, 27, 27, ${flashAlpha * 0.2})`);
          ctx.fillStyle = flashGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, maxR * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Phase 2: Dual expanding shockwave domes (filled soft bands, zero outlines)
        const wave1P = Math.min(1, Math.max(0, (blastP - 0.02) / 0.58));
        if (wave1P > 0 && wave1P < 1) {
          const r1 = 60 + Math.pow(wave1P, 0.72) * maxR;
          const a1 = (1 - wave1P) * 0.55;
          const w1Grad = ctx.createRadialGradient(cx, cy, r1 * 0.78, cx, cy, r1);
          w1Grad.addColorStop(0, 'rgba(254, 240, 138, 0)');
          w1Grad.addColorStop(0.55, `rgba(251, 146, 60, ${a1 * 0.65})`);
          w1Grad.addColorStop(0.84, `rgba(255, 255, 255, ${a1})`);
          w1Grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, 0.68);
          ctx.fillStyle = w1Grad;
          ctx.beginPath();
          ctx.arc(0, 0, r1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const wave2P = Math.min(1, Math.max(0, (blastP - 0.14) / 0.62));
        if (wave2P > 0 && wave2P < 1) {
          const r2 = 40 + Math.pow(wave2P, 0.78) * maxR * 0.92;
          const a2 = (1 - wave2P) * 0.42;
          const w2Grad = ctx.createRadialGradient(cx, cy, r2 * 0.82, cx, cy, r2);
          w2Grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
          w2Grad.addColorStop(0.6, `rgba(239, 68, 68, ${a2 * 0.7})`);
          w2Grad.addColorStop(0.88, `rgba(254, 243, 199, ${a2})`);
          w2Grad.addColorStop(1, 'rgba(254, 243, 199, 0)');
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, 0.68);
          ctx.fillStyle = w2Grad;
          ctx.beginPath();
          ctx.arc(0, 0, r2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Phase 3: Ground-zero scorch bed & roaring core fireball
        const coreScale = Math.min(1, blastP / 0.18);
        const coreR = (95 + coreScale * 175) * (1 - Math.max(0, blastP - 0.55) * 0.45);
        const coreGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, coreR * 1.4);
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${0.9 * fade})`);
        coreGrad.addColorStop(0.28, `rgba(253, 224, 71, ${0.85 * fade})`);
        coreGrad.addColorStop(0.58, `rgba(234, 88, 12, ${0.65 * fade})`);
        coreGrad.addColorStop(1, 'rgba(69, 10, 10, 0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.62);
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, coreR * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Phase 4: Colossal rising Tsar Bomba mushroom stem + Wilson ring + cap
        const riseP = Math.min(1, Math.max(0, (blastP - 0.06) / 0.52));
        if (riseP > 0) {
          const easeRise = 1 - Math.pow(1 - riseP, 2.4);
          const stemH = 290 * easeRise;
          const capY = cy - stemH;
          const capR = 95 + easeRise * 165;
          const stemW = 44 + easeRise * 32;

          ctx.globalAlpha = fade * 0.96;

          const stemGrad = ctx.createLinearGradient(cx - stemW, cy, cx + stemW, cy);
          stemGrad.addColorStop(0, 'rgba(120, 53, 15, 0)');
          stemGrad.addColorStop(0.28, 'rgba(234, 88, 12, 0.78)');
          stemGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.92)');
          stemGrad.addColorStop(0.72, 'rgba(234, 88, 12, 0.78)');
          stemGrad.addColorStop(1, 'rgba(120, 53, 15, 0)');
          ctx.fillStyle = stemGrad;
          ctx.beginPath();
          ctx.moveTo(cx - stemW * 1.15, cy + 12);
          ctx.quadraticCurveTo(cx - stemW * 0.6, cy - stemH * 0.45, cx - stemW * 0.88, capY + 26);
          ctx.lineTo(cx + stemW * 0.88, capY + 26);
          ctx.quadraticCurveTo(cx + stemW * 0.6, cy - stemH * 0.45, cx + stemW * 1.15, cy + 12);
          ctx.closePath();
          ctx.fill();

          const collarY = cy - stemH * 0.48;
          const collarW = stemW * (2.6 + Math.sin(fx.elapsed * 2.5) * 0.12);
          const collarGrad = ctx.createRadialGradient(cx, collarY, 10, cx, collarY, collarW);
          collarGrad.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
          collarGrad.addColorStop(0.58, 'rgba(254, 243, 199, 0.55)');
          collarGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
          ctx.save();
          ctx.translate(cx, collarY);
          ctx.scale(1, 0.34);
          ctx.fillStyle = collarGrad;
          ctx.beginPath();
          ctx.arc(0, 0, collarW, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          const outerCapLobes = [
            { ox: -0.96, oy: 0.08, r: 0.44 },
            { ox: 0.96, oy: 0.08, r: 0.44 },
            { ox: -0.68, oy: -0.22, r: 0.52 },
            { ox: 0.68, oy: -0.22, r: 0.52 },
            { ox: -0.32, oy: -0.42, r: 0.58 },
            { ox: 0.32, oy: -0.42, r: 0.58 },
            { ox: 0, oy: -0.5, r: 0.62 },
          ];
          for (const l of outerCapLobes) {
            const lx = cx + l.ox * capR;
            const ly = capY + l.oy * capR * 0.68;
            const lr = l.r * capR;
            const lg = ctx.createRadialGradient(lx, ly + lr * 0.25, lr * 0.08, lx, ly, lr);
            lg.addColorStop(0, '#f97316');
            lg.addColorStop(0.38, '#b91c1c');
            lg.addColorStop(0.72, '#3f3f46');
            lg.addColorStop(1, 'rgba(24, 24, 27, 0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(lx, ly, lr, 0, Math.PI * 2);
            ctx.fill();
          }

          const innerCapLobes = [
            { ox: -0.55, oy: 0.1, r: 0.38 },
            { ox: 0.55, oy: 0.1, r: 0.38 },
            { ox: -0.24, oy: -0.1, r: 0.44 },
            { ox: 0.24, oy: -0.1, r: 0.44 },
            { ox: 0, oy: -0.2, r: 0.5 },
          ];
          for (const l of innerCapLobes) {
            const pulse = 1 + Math.sin(fx.elapsed * 10 + l.ox * 6) * 0.06;
            const lx = cx + l.ox * capR;
            const ly = capY + l.oy * capR * 0.66;
            const lr = l.r * capR * pulse;
            const lg = ctx.createRadialGradient(lx, ly + lr * 0.15, 4, lx, ly, lr);
            lg.addColorStop(0, '#ffffff');
            lg.addColorStop(0.35, '#fef08a');
            lg.addColorStop(0.7, 'rgba(249, 115, 22, 0.85)');
            lg.addColorStop(1, 'rgba(153, 27, 27, 0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(lx, ly, lr, 0, Math.PI * 2);
            ctx.fill();
          }

          for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * Math.PI * 2 + blastP * 1.4;
            const distR = capR * (0.65 + (i % 3) * 0.28 + blastP * 0.35);
            const ex = cx + Math.cos(ang) * distR;
            const ey = capY + Math.sin(ang) * distR * 0.48 + (i % 2 === 0 ? -1 : 1) * blastP * 34;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.9)' : 'rgba(251, 146, 60, 0.85)';
            ctx.beginPath();
            ctx.arc(ex, ey, 2.2 + (i % 3) * 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      } else if (fx.kind === 'emp_pulse') {
        // Tesla Lv.25+ Global EMP Electromagnetic Pulse (Range 1000)
        const { x, y } = fx.position;
        const expand = Math.sin(progress * Math.PI * 0.5);
        const curR = 28 + expand * (fx.radius - 28);
        const alpha = Math.max(0, 1 - progress);

        ctx.save();
        // EMP dome fill (scaled to match perspective-tilted ellipse)
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, 0.62);
        const eg = ctx.createRadialGradient(0, 0, curR * 0.2, 0, 0, curR);
        eg.addColorStop(0, 'rgba(56, 189, 248, 0)');
        eg.addColorStop(0.75, `rgba(56, 189, 248, ${alpha * 0.25})`);
        eg.addColorStop(0.95, `rgba(224, 242, 254, ${alpha * 0.65})`);
        eg.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(0, 0, curR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Radial jagged electric arcs
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2 + progress * 1.4;
          const r1 = curR * 0.55;
          const r2 = curR * 0.96;
          const midA = ang + (a % 2 === 0 ? 0.08 : -0.08);
          ctx.strokeStyle = `rgba(186, 230, 253, ${alpha * 0.88})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 * 0.62);
          ctx.lineTo(x + Math.cos(midA) * ((r1 + r2) * 0.5), y + Math.sin(midA) * ((r1 + r2) * 0.5) * 0.62);
          ctx.lineTo(x + Math.cos(ang) * r2, y + Math.sin(ang) * r2 * 0.62);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'kamehameha_beam' && fx.endPosition) {
        // Golden Kamehameha: thick golden beam trail + traveling energy rings + enemy scatter splash!
        const sx = fx.position.x;
        const sy = fx.position.y;
        const ex = fx.endPosition.x;
        const ey = fx.endPosition.y;
        const dx = ex - sx;
        const dy = ey - sy;
        const ang = Math.atan2(dy, dx);
        const extendT = Math.min(1, progress / 0.25);
        const fade = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
        const curEx = sx + dx * extendT;
        const curEy = sy + dy * extendT;

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.lineCap = 'round';

        // Outer amber-gold beam trail
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 30 * (0.7 + 0.3 * Math.sin(progress * 18));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(curEx, curEy);
        ctx.stroke();

        // Mid golden beam
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 17;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(curEx, curEy);
        ctx.stroke();

        // Blazing white-gold core
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(curEx, curEy);
        ctx.stroke();

        // Traveling golden shock-rings along the beam trail
        for (let r = 0; r < 4; r++) {
          const rt = (progress * 2.2 + r * 0.25) % 1;
          const rx = sx + dx * rt * extendT;
          const ry = sy + dy * rt * extendT;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ang);
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, 6, 18, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Golden scatter / splash bursts on hit enemies & impact endpoint
        const splashTargets = [...(fx.points ?? []), fx.endPosition];
        if (progress >= 0.16) {
          const sp = (progress - 0.16) / 0.84;
          for (let ti = 0; ti < splashTargets.length; ti++) {
            const pt = splashTargets[ti];
            const isEnd = ti === splashTargets.length - 1;
            const rays = isEnd ? 10 : 7;
            const maxR = isEnd ? 56 : 36;
            for (let k = 0; k < rays; k++) {
              const ra = (k / rays) * Math.PI * 2 + ti * 0.6 + sp * 0.5;
              const r0 = 6 + sp * (maxR * 0.45);
              const r1 = r0 + (1 - sp) * (maxR * 0.65);
              ctx.strokeStyle = k % 2 === 0 ? '#fde047' : '#fef9c3';
              ctx.lineWidth = (isEnd ? 3.4 : 2.5) * (1 - sp * 0.7);
              ctx.beginPath();
              ctx.moveTo(pt.x + Math.cos(ra) * r0, pt.y + Math.sin(ra) * r0);
              ctx.lineTo(pt.x + Math.cos(ra) * r1, pt.y + Math.sin(ra) * r1);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      } else if (fx.kind === 'spirit_bomb_orb') {
        // Spirit Bomb: charge overhead (0..0.56) -> massive energy detonation (0.56..1.0)
        const { x, y } = fx.position;
        const chargeEnd = 0.56;
        ctx.save();
        if (progress < chargeEnd) {
          const cp = progress / chargeEnd;
          const orbY = y - 92;
          const orbR = 8 + cp * 38;

          // Inward-streaming energy wisps gathering into the Spirit Bomb
          for (let w = 0; w < 10; w++) {
            const wa = (w / 10) * Math.PI * 2 + cp * 3.2;
            const distR = orbR + (1 - (cp * 1.8 + w * 0.1) % 1) * 95;
            ctx.strokeStyle = w % 2 === 0 ? 'rgba(56, 189, 248, 0.82)' : 'rgba(250, 204, 21, 0.75)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(wa) * distR, orbY + Math.sin(wa) * distR);
            ctx.lineTo(x + Math.cos(wa) * (distR - 18), orbY + Math.sin(wa) * (distR - 18));
            ctx.stroke();
          }

          // Growing Spirit Bomb sphere
          const og = ctx.createRadialGradient(x, orbY, 2, x, orbY, orbR);
          og.addColorStop(0, '#ffffff');
          og.addColorStop(0.35, '#bae6fd');
          og.addColorStop(0.75, 'rgba(14, 165, 233, 0.85)');
          og.addColorStop(1, 'rgba(14, 165, 233, 0)');
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.arc(x, orbY, orbR, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Massive Spirit Bomb Detonation across full radius!
          const bp = (progress - chargeEnd) / (1 - chargeEnd);
          const curR = 38 + Math.sin(bp * Math.PI * 0.5) * (fx.radius - 20);
          const alpha = Math.max(0, 1 - bp);

          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1, 0.56);
          const bg = ctx.createRadialGradient(0, 0, 6, 0, 0, curR);
          bg.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          bg.addColorStop(0.35, `rgba(125, 211, 252, ${alpha * 0.9})`);
          bg.addColorStop(0.7, `rgba(250, 204, 21, ${alpha * 0.55})`);
          bg.addColorStop(1, 'rgba(14, 165, 233, 0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(0, 0, curR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.strokeStyle = `rgba(254, 240, 138, ${alpha * 0.95})`;
          ctx.lineWidth = 5 * (1 - bp * 0.6);
          ctx.beginPath();
          ctx.ellipse(x, y, curR, curR * 0.56, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if ((fx.kind === 'line_beam' || fx.kind === 'dash_slash') && fx.endPosition) {
        ctx.beginPath();
        ctx.moveTo(fx.position.x, fx.position.y);
        ctx.lineTo(fx.endPosition.x, fx.endPosition.y);
        ctx.lineCap = 'round';
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.radius * (1 - progress * 0.5);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, fx.radius * 0.25 * (1 - progress));
        ctx.stroke();
      } else if (fx.kind === 'meteor') {
        // Dramatic descending Meteor Fireball + Fiery Ground Target Rune + Molten Shockwave!
        const impactT = 0.34;
        const { x, y } = fx.position;

        if (progress < impactT) {
          const fallT = progress / impactT; // 0 -> 1
          // Glowing crimson-gold target circle on ground
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(x, y, fx.radius, fx.radius * 0.68, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.18 + 0.22 * fallT})`;
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 5]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Descending flaming meteor rock + blazing comet tail from upper-left sky!
          const startX = x - 140;
          const startY = y - 280;
          const mx = startX + (x - startX) * fallT;
          const my = startY + (y - startY) * fallT;

          const tailGrad = ctx.createLinearGradient(mx - 65, my - 130, mx, my);
          tailGrad.addColorStop(0, 'rgba(249, 115, 22, 0)');
          tailGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.72)');
          tailGrad.addColorStop(1, '#fef08a');
          ctx.beginPath();
          ctx.moveTo(mx - 65, my - 130);
          ctx.lineTo(mx, my);
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 24;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(mx, my, 24, 0, Math.PI * 2);
          ctx.fillStyle = '#f97316';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(mx, my, 15, 0, Math.PI * 2);
          ctx.fillStyle = '#fef08a';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(mx - 3, my - 3, 9, 0, Math.PI * 2);
          ctx.fillStyle = '#7c2d12';
          ctx.fill();
        } else {
          const postT = (progress - impactT) / (1 - impactT); // 0 -> 1
          const postAlpha = Math.max(0, 1 - postT);
          const r = fx.radius * (0.45 + 0.65 * Math.pow(postT, 0.55));

          // Scorching magma fireball elliptical ground gradient
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1, 0.62);
          const blastGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
          blastGrad.addColorStop(0, `rgba(255, 255, 255, ${0.9 * postAlpha})`);
          blastGrad.addColorStop(0.32, `rgba(253, 224, 71, ${0.78 * postAlpha})`);
          blastGrad.addColorStop(0.68, `rgba(249, 115, 22, ${0.55 * postAlpha})`);
          blastGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = blastGrad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Outer blazing elliptical shockwave ring
          ctx.globalAlpha = postAlpha;
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 5.5 * postAlpha;
          ctx.stroke();

          // Radiating fiery flare spikes (projected onto ground plane)
          for (let s = 0; s < 8; s++) {
            const ang = (s * Math.PI) / 4 + postT * 0.4;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * r * 0.35, y + Math.sin(ang) * r * 0.35 * 0.62);
            ctx.lineTo(x + Math.cos(ang) * r * 1.08, y + Math.sin(ang) * r * 1.08 * 0.62);
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 3 * postAlpha;
            ctx.stroke();
          }
        }
      } else if (fx.kind === 'lava_eruption') {
        // Vulcan Magma Eruption: Ground cracks open -> towering molten lava geysers & parabolic magma bombs!
        const { x, y } = fx.position;
        const r = fx.radius;
        const fadeOut = progress > 0.75 ? Math.max(0, (1 - progress) / 0.25) : 1;
        const crackGrow = Math.min(1, progress / 0.18);
        const eruptT = progress < 0.14 ? 0 : Math.min(1, (progress - 0.14) / 0.68);
        const plumeH = Math.sin(eruptT * Math.PI) * 112;

        ctx.globalAlpha = fadeOut;

        // 1. Glowing Molten Earth Fissures Splitting Open Across the Ground
        ctx.save();
        ctx.translate(x, y);
        const baseGlow = ctx.createRadialGradient(0, 0, 6, 0, 0, r * 0.95);
        baseGlow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        baseGlow.addColorStop(0.5, 'rgba(234, 88, 12, 0.42)');
        baseGlow.addColorStop(1, 'rgba(127, 29, 29, 0)');
        ctx.fillStyle = baseGlow;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.95, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();

        for (let f = 0; f < 7; f++) {
          const fang = (f / 7) * Math.PI * 2 + 0.35;
          const flen = r * (0.45 + (f % 3) * 0.22) * crackGrow;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          let px = 0;
          let py = 0;
          for (let s = 1; s <= 3; s++) {
            const jitter = Math.sin(f * 7 + s * 3) * 0.28;
            px += Math.cos(fang + jitter) * (flen / 3);
            py += Math.sin(fang + jitter) * (flen / 3) * 0.58;
            ctx.lineTo(px, py);
          }
          ctx.strokeStyle = '#7c2d12';
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        ctx.restore();

        // 2. Five Towering Lava Geyser Plumes Erupting Upward From Ground Fissures!
        if (plumeH > 2) {
          const geysers: Array<[number, number, number, number]> = [
            [0, 0, 1.0, 26],
            [-r * 0.4, -r * 0.14, 0.72, 16],
            [r * 0.42, -r * 0.1, 0.78, 18],
            [-r * 0.22, r * 0.2, 0.64, 14],
            [r * 0.26, r * 0.18, 0.68, 15],
          ];
          for (let g = 0; g < geysers.length; g++) {
            const [ox, oy, hMult, baseW] = geysers[g];
            const gx = x + ox;
            const gy = y + oy;
            const gh = plumeH * hMult;
            const wobble = Math.sin(progress * 26 + g * 1.9) * 5;

            const lGrad = ctx.createLinearGradient(gx, gy + 4, gx, gy - gh);
            lGrad.addColorStop(0, '#fef08a');
            lGrad.addColorStop(0.35, '#f97316');
            lGrad.addColorStop(0.75, '#dc2626');
            lGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');

            ctx.fillStyle = lGrad;
            ctx.beginPath();
            ctx.moveTo(gx - baseW, gy + 4);
            ctx.quadraticCurveTo(gx - baseW * 0.65, gy - gh * 0.55, gx + wobble, gy - gh);
            ctx.quadraticCurveTo(gx + baseW * 0.65, gy - gh * 0.55, gx + baseW, gy + 4);
            ctx.closePath();
            ctx.fill();

            // White-hot molten core jet
            ctx.fillStyle = 'rgba(254, 249, 195, 0.82)';
            ctx.beginPath();
            ctx.moveTo(gx - baseW * 0.42, gy + 2);
            ctx.quadraticCurveTo(gx - baseW * 0.2, gy - gh * 0.45, gx + wobble * 0.5, gy - gh * 0.72);
            ctx.quadraticCurveTo(gx + baseW * 0.2, gy - gh * 0.45, gx + baseW * 0.42, gy + 2);
            ctx.closePath();
            ctx.fill();
          }

          // 3. 14 Parabolic Magma Bombs & Glowing Lava Droplets Flinging Outward & Falling Back!
          for (let b = 0; b < 14; b++) {
            const bAng = b * 2.39996 + 0.4;
            const bDist = r * (0.35 + (b % 4) * 0.22) * eruptT;
            const arcLift = Math.sin(eruptT * Math.PI) * (55 + (b % 3) * 32);
            const bx = x + Math.cos(bAng) * bDist;
            const by = y + Math.sin(bAng) * bDist * 0.58 - arcLift;
            const br = 3.2 + (b % 3) * 1.4;

            ctx.fillStyle = b % 2 === 0 ? '#fef08a' : '#f97316';
            ctx.strokeStyle = '#7c2d12';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (fx.kind === 'supernova_meteor') {
        // Vulcan Supernova Burst: Blazing Meteorite Falls From Sky -> Explodes ONLY on Ground Impact!
        const impactT = 0.38;
        const { x, y } = fx.position;

        if (progress < impactT) {
          const fallT = progress / impactT;
          const easeFall = fallT * fallT; // accelerates downward!

          // Ground target solar rune + shrinking shadow as meteor descends
          ctx.globalAlpha = 0.72 + 0.28 * fallT;
          ctx.beginPath();
          ctx.ellipse(x, y, fx.radius * 0.42, fx.radius * 0.26, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.15 + 0.28 * easeFall})`;
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([8, 5]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Contracting impact shadow under descending meteorite
          ctx.fillStyle = `rgba(18, 8, 4, ${0.22 + 0.42 * easeFall})`;
          ctx.beginPath();
          ctx.ellipse(x, y, 42 - 18 * easeFall, 20 - 8 * easeFall, 0, 0, Math.PI * 2);
          ctx.fill();

          // Descending Fiery Meteorite from high upper-left sky!
          const startX = x - 180;
          const startY = y - 340;
          const mx = startX + (x - startX) * easeFall;
          const my = startY + (y - startY) * easeFall;

          // Blazing plasma comet tail
          const tailGrad = ctx.createLinearGradient(mx - 85, my - 160, mx, my);
          tailGrad.addColorStop(0, 'rgba(239, 68, 68, 0)');
          tailGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.78)');
          tailGrad.addColorStop(1, '#fef9c3');
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 30;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mx - 85, my - 160);
          ctx.lineTo(mx, my);
          ctx.stroke();

          // Outer solar fireball halo
          const mGlow = ctx.createRadialGradient(mx, my, 4, mx, my, 38);
          mGlow.addColorStop(0, '#ffffff');
          mGlow.addColorStop(0.45, 'rgba(253, 224, 71, 0.92)');
          mGlow.addColorStop(0.8, 'rgba(249, 115, 22, 0.6)');
          mGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = mGlow;
          ctx.beginPath();
          ctx.arc(mx, my, 38, 0, Math.PI * 2);
          ctx.fill();

          // Cracked dark volcanic meteorite core
          ctx.fillStyle = '#431407';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(mx, my, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // EXACT TOUCHDOWN: MASSIVE SUPERNOVA DETONATION!
          const postT = (progress - impactT) / (1 - impactT);
          const postAlpha = Math.max(0, 1 - Math.pow(postT, 1.35));
          const r = fx.radius * (0.25 + 0.85 * Math.pow(postT, 0.45));

          // 1. Blinding Supernova Core Flash & Fireball
          const blastGrad = ctx.createRadialGradient(x, y, 4, x, y, r);
          blastGrad.addColorStop(0, `rgba(255, 255, 255, ${0.96 * postAlpha})`);
          blastGrad.addColorStop(0.28, `rgba(254, 240, 138, ${0.86 * postAlpha})`);
          blastGrad.addColorStop(0.62, `rgba(249, 115, 22, ${0.62 * postAlpha})`);
          blastGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          ctx.fillStyle = blastGrad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();

          // 2. Dual Expanding Ground Shockwave Rings
          ctx.globalAlpha = postAlpha;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 7 * postAlpha;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4.5 * postAlpha;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 0.74, r * 0.44, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 3. 14 Radiating Solar Corona Flare Beams
          for (let s = 0; s < 14; s++) {
            const ang = (s / 14) * Math.PI * 2 + postT * 0.35;
            ctx.strokeStyle = s % 2 === 0 ? '#fef9c3' : '#fb923c';
            ctx.lineWidth = (s % 2 === 0 ? 3.8 : 2.4) * postAlpha;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * r * 0.22, y + Math.sin(ang) * r * 0.14);
            ctx.lineTo(x + Math.cos(ang) * r * 1.15, y + Math.sin(ang) * r * 0.72);
            ctx.stroke();
          }

          // 4. 16 Blazing Magma Shards Flying Outward From Impact Crater
          for (let m = 0; m < 16; m++) {
            const ma = m * 2.39996;
            const md = r * (0.3 + (m % 4) * 0.2) * Math.pow(postT, 0.7);
            const mlift = Math.sin(postT * Math.PI) * (42 + (m % 3) * 26);
            ctx.fillStyle = m % 2 === 0 ? '#fef08a' : '#f97316';
            ctx.beginPath();
            ctx.arc(x + Math.cos(ma) * md, y + Math.sin(ma) * md * 0.58 - mlift, 3.6 * postAlpha + 1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (fx.kind === 'mjolnir_boomerang' && fx.endPosition) {
        // Thor Mjolnir Throw: Spinning Uru Hammer flies out to target, strikes with lightning burst, returns to Thor!
        const start = fx.position;
        const end = fx.endPosition;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const outEnd = 0.48;
        const backStart = 0.54;

        let frac: number;
        if (progress < outEnd) {
          frac = 1 - Math.pow(1 - progress / outEnd, 2.2);
        } else if (progress < backStart) {
          frac = 1;
        } else {
          const retP = (progress - backStart) / (1 - backStart);
          frac = 1 - Math.pow(retP, 1.8);
        }

        // Slight lateral boomerang curve on return trip
        const retArc = progress > backStart ? Math.sin(((progress - backStart) / (1 - backStart)) * Math.PI) * 18 : 0;
        const len = Math.hypot(dx, dy) || 1;
        const px = -dy / len;
        const py = dx / len;
        const hx = start.x + dx * frac + px * retArc;
        const hy = start.y + dy * frac + py * retArc;

        // 1. Impact thunder burst at far target when hammer strikes (0.44..0.82)
        if (progress >= 0.44) {
          const impP = Math.min(1, (progress - 0.44) / 0.38);
          const impA = Math.max(0, 1 - impP);
          ctx.save();
          ctx.translate(end.x, end.y);
          ctx.strokeStyle = `rgba(224, 242, 254, ${impA})`;
          ctx.lineWidth = 3.5 * (1 - impP * 0.4);
          ctx.beginPath();
          ctx.arc(0, 0, 14 + impP * 44, 0, Math.PI * 2);
          ctx.stroke();
          for (let sp = 0; sp < 6; sp++) {
            const sa = (sp / 6) * Math.PI * 2 + 0.3;
            ctx.strokeStyle = `rgba(56, 189, 248, ${impA})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(sa) * 8, Math.sin(sa) * 8);
            ctx.lineTo(Math.cos(sa) * (16 + impP * 32), Math.sin(sa) * (16 + impP * 32));
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3. Spinning Detailed Mjolnir Hammer!
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(progress * Math.PI * 12);

        // Electric aura around hammer
        const mGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
        mGlow.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
        mGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.48)');
        mGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = mGlow;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();

        // Leather-wrapped handle
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-3, 4, 6, 16);
        ctx.strokeRect(-3, 4, 6, 16);

        // Uru Hammerhead with beveled silver-blue plates & gold runes
        const hGrad = ctx.createLinearGradient(-15, -10, 15, 6);
        hGrad.addColorStop(0, '#e2e8f0');
        hGrad.addColorStop(0.5, '#94a3b8');
        hGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = hGrad;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-15, -10, 30, 16, 3);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-8, -2);
        ctx.lineTo(8, -2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'sky_lightning') {
        // Ragnarok Lightning (Tesla-Style): Multi-Layer Freshly Jagged Electric Bolts, Branching Tesla Arcs & Crackling Impact Flares!
        const { x, y } = fx.position;
        const r = fx.radius;
        const boltAlpha = progress < 0.65 ? Math.max(0, 1 - Math.pow(progress / 0.65, 1.6)) : 0;
        const residueAlpha = progress < 0.08 ? progress / 0.08 : Math.max(0, 1 - Math.pow((progress - 0.08) / 0.92, 1.5));

        const drawTeslaArc = (
          ax: number,
          ay: number,
          bx: number,
          by: number,
          segs: number,
          jitterAmt: number,
          coreW: number,
          arcAlpha: number,
        ) => {
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const pts: Array<[number, number]> = [];
          for (let s = 0; s < segs; s++) {
            const t = s / segs;
            const j = s === 0 ? 0 : (Math.random() - 0.5) * jitterAmt;
            pts.push([ax + dx * t + nx * j, ay + dy * t + ny * j]);
          }
          pts.push([bx, by]);

          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          };

          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          // Layer 1: Wide electric cyan glow aura
          trace();
          ctx.strokeStyle = '#38bdf8';
          ctx.globalAlpha = arcAlpha * 0.42;
          ctx.lineWidth = coreW * 4.5;
          ctx.stroke();

          // Layer 2: Bright cyan bolt
          trace();
          ctx.strokeStyle = '#38bdf8';
          ctx.globalAlpha = arcAlpha;
          ctx.lineWidth = coreW * 2.1;
          ctx.stroke();

          // Layer 3: Razor-sharp pure white electric core
          trace();
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = arcAlpha;
          ctx.lineWidth = coreW;
          ctx.stroke();
          ctx.globalAlpha = alpha;
          return pts;
        };

        const strikeSpots: Array<[number, number]> = [
          [x, y],
          [x - r * 0.36, y + 10],
          [x + r * 0.36, y - 6],
        ];

        // 1. Subtle scorched electric ground aura & crackling Tesla surface arcs
        if (residueAlpha > 0.02) {
          ctx.save();
          const scorchG = ctx.createRadialGradient(x, y, 6, x, y, r * 0.85);
          scorchG.addColorStop(0, `rgba(14, 165, 233, ${0.35 * residueAlpha})`);
          scorchG.addColorStop(0.55, `rgba(15, 23, 42, ${0.55 * residueAlpha})`);
          scorchG.addColorStop(1, 'rgba(15, 23, 42, 0)');
          ctx.fillStyle = scorchG;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 0.85, r * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Live crackling Tesla ground arcs dancing between strike nodes & perimeter
          for (let sIdx = 0; sIdx < strikeSpots.length; sIdx++) {
            const [sx, sy] = strikeSpots[sIdx];
            const [nx, ny] = strikeSpots[(sIdx + 1) % strikeSpots.length];
            if (Math.random() < 0.78) {
              drawTeslaArc(sx, sy, nx, ny, 5, 14, 1.5, residueAlpha * 0.85);
            }
            const ang = Math.random() * Math.PI * 2;
            const rad = r * (0.3 + Math.random() * 0.5);
            drawTeslaArc(
              sx,
              sy,
              sx + Math.cos(ang) * rad,
              sy + Math.sin(ang) * rad * 0.62,
              4,
              12,
              1.3,
              residueAlpha * 0.72,
            );
          }
          ctx.restore();
        }

        // 2. THREE Freshly Jagged Tesla Sky Bolts + Branching Forks + Electric Impact Flares
        if (boltAlpha > 0.02) {
          for (let b = 0; b < strikeSpots.length; b++) {
            const [tx, ty] = strikeSpots[b];
            const delay = b * 0.03;
            const localP = Math.max(0, progress - delay);
            const dropFrac = Math.min(1, localP / 0.08);
            if (dropFrac <= 0) continue;

            const topY = ty - 310;
            const curY = topY + 310 * dropFrac;
            const pts = drawTeslaArc(
              tx + (Math.random() - 0.5) * 18,
              topY,
              tx,
              curY,
              10,
              b === 0 ? 34 : 24,
              b === 0 ? 3.0 : 2.2,
              boltAlpha,
            );

            // Branching Tesla side-forks snapping off mid-bolt
            if (pts.length > 5 && Math.random() < 0.85) {
              const mid = pts[Math.floor(pts.length * 0.5)];
              const side = b === 1 ? -1 : 1;
              drawTeslaArc(
                mid[0],
                mid[1],
                mid[0] + side * (28 + Math.random() * 26),
                mid[1] + 38 + Math.random() * 28,
                4,
                14,
                1.4,
                boltAlpha * 0.8,
              );
            }

            // Bright Tesla electric impact flare at strike node
            if (dropFrac >= 0.95) {
              const flareR = b === 0 ? 22 : 15;
              const flare = ctx.createRadialGradient(tx, ty, 1, tx, ty, flareR);
              flare.addColorStop(0, `rgba(255, 255, 255, ${boltAlpha})`);
              flare.addColorStop(0.4, `rgba(125, 211, 252, ${boltAlpha * 0.85})`);
              flare.addColorStop(1, 'rgba(56, 189, 248, 0)');
              ctx.fillStyle = flare;
              ctx.beginPath();
              ctx.arc(tx, ty, flareR, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else if (fx.kind === 'thunder_slam') {
        // Thor Thunderclap Slam: NO explosion while jumping (0..0.46) -> Massive shockwave upon landing (0.46..1.0)!
        const landT = 0.46;
        const { x, y } = fx.position;
        const r = fx.radius;

        if (progress < landT) {
          // Subtle shadow shrinking as Thor leaps skyward
          const airP = Math.max(0, (progress - 0.1) / (landT - 0.1));
          const shScale = 1 - Math.sin(airP * Math.PI) * 0.45;
          ctx.fillStyle = `rgba(12, 18, 28, ${0.32 * shScale})`;
          ctx.beginPath();
          ctx.ellipse(x, y + 10, 24 * shScale, 10 * shScale, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // EXACT LANDING IMPACT: Blinding thunder flash + dual shockwaves + 8 ground lightning forks + sparks!
          const postP = (progress - landT) / (1 - landT);
          const alpha = Math.max(0, 1 - Math.pow(postP, 1.35));
          const ease = 1 - Math.pow(1 - postP, 2.4);
          const rOuter = r * (0.18 + 0.86 * ease);
          const rInner = r * (0.12 + 0.62 * ease);

          // 1. White-cyan electric impact core flash
          if (postP < 0.35) {
            const flashA = (1 - postP / 0.35) * 0.85;
            const fg = ctx.createRadialGradient(x, y, 2, x, y, r * 0.55);
            fg.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
            fg.addColorStop(0.5, `rgba(56, 189, 248, ${flashA * 0.7})`);
            fg.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.ellipse(x, y, r * 0.55, r * 0.34, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // 2. Dual elliptical thunder shockwave rings
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 6.5 * alpha + 1;
          ctx.beginPath();
          ctx.ellipse(x, y, rOuter, rOuter * 0.58, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 3.8 * alpha + 0.8;
          ctx.beginPath();
          ctx.ellipse(x, y, rInner, rInner * 0.58, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 3. 8 jagged lightning forks radiating outward along the ground
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + 0.2;
            const len = rOuter * (0.88 + (i % 2) * 0.16);
            ctx.strokeStyle = i % 2 === 0 ? '#e0f2fe' : '#38bdf8';
            ctx.lineWidth = 2.4 * alpha + 0.6;
            ctx.beginPath();
            ctx.moveTo(x, y);
            let px = x;
            let py = y;
            for (let s = 1; s <= 3; s++) {
              const jitter = Math.sin(i * 9 + s * 4) * 0.22;
              px = x + Math.cos(ang + jitter) * (len * (s / 3));
              py = y + Math.sin(ang + jitter) * (len * (s / 3)) * 0.58;
              ctx.lineTo(px, py);
            }
            ctx.stroke();
          }

          // 4. 14 electric sparks flying outward from the hammer impact
          for (let sp = 0; sp < 14; sp++) {
            const sa = sp * 2.39996;
            const sd = r * (0.25 + (sp % 4) * 0.2) * ease;
            const slift = Math.sin(postP * Math.PI) * (28 + (sp % 3) * 18);
            ctx.fillStyle = sp % 2 === 0 ? '#ffffff' : '#7dd3fc';
            ctx.beginPath();
            ctx.arc(x + Math.cos(sa) * sd, y + Math.sin(sa) * sd * 0.58 - slift, 2.8 * alpha + 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (fx.kind === 'scythe_whirl') {
        // Mordred Soul Scythe: 1.5x Larger (r = 75, diameter 150px) 360° Spinning Chained Soul Scythe!
        const { x, y } = fx.position;
        const r = fx.radius || 75;
        const fade = progress > 0.7 ? Math.max(0, (1 - progress) / 0.3) : 1;
        const spin = progress * Math.PI * 4.5; // 2.25 full 360° revolutions!

        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = fade;

        // 1. Dual 360° circular scythe-slash trails at radius 75 (diameter 150px)
        ctx.save();
        ctx.rotate(spin);
        const arcGrad = ctx.createRadialGradient(0, 0, r * 0.62, 0, 0, r);
        arcGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
        arcGrad.addColorStop(0.65, 'rgba(168, 85, 247, 0.34)');
        arcGrad.addColorStop(1, 'rgba(74, 222, 128, 0.72)');
        ctx.fillStyle = arcGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 1.45, 0);
        ctx.stroke();

        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(0, 0, r - 2, -Math.PI * 1.2, 0);
        ctx.stroke();

        ctx.strokeStyle = '#ecfccb';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, r - 1, -Math.PI * 0.75, 0);
        ctx.stroke();

        // 2. Visible Soul Chain Links connecting center -> orbiting crescent scythe blade at r = 75!
        for (let lk = 1; lk <= 7; lk++) {
          const lx = (lk / 8) * (r - 8);
          ctx.fillStyle = lk % 2 === 0 ? '#cbd5e1' : '#4ade80';
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(lx, 0, 4.6, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // 3. Orbiting Razor Crescent Scythe Head at exact r
        ctx.save();
        ctx.translate(r - 2, 0);
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(4, -2);
        ctx.quadraticCurveTo(12, -22, -16, -26);
        ctx.quadraticCurveTo(2, -12, -2, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // 4. Ghostly green soul wisps spiraling inward to heal Mordred
        for (let w = 0; w < 8; w++) {
          const wp = (progress * 1.5 + w * 0.125) % 1;
          const wa = w * 0.85 - progress * 5;
          const wr = r * (1 - wp * 0.82);
          ctx.fillStyle = w % 2 === 0 ? '#86efac' : '#d8b4fe';
          ctx.beginPath();
          ctx.arc(Math.cos(wa) * wr, Math.sin(wa) * wr, 3.0 * (1 - wp * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 'hellgate_portal') {
        // Ultra-Crisp Obsidian Hellgate Portal: Sharp Stone Archway, Carved Runes, Swirling Vortex & Tractor Tethers!
        const { x, y } = fx.position;
        const r = fx.radius;
        const openP = progress < 0.16 ? progress / 0.16 : progress > 0.8 ? Math.max(0, (1 - progress) / 0.2) : 1;
        const gateEase = 1 - Math.pow(1 - openP, 2.5);

        ctx.save();
        ctx.translate(x, y);

        // 1. Crisp Ground Summoning Sigil & Abyssal Floor Shadow
        ctx.fillStyle = `rgba(9, 4, 20, ${0.78 * gateEase})`;
        ctx.beginPath();
        ctx.ellipse(0, 6, r * 0.68 * gateEase, r * 0.38 * gateEase, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.scale(1, 0.54);
        ctx.rotate(state.elapsedTime * 2.8);
        ctx.strokeStyle = `rgba(216, 180, 254, ${0.92 * gateEase})`;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([14, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.64 * gateEase, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.85 * gateEase})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.44 * gateEase, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 2. Razor-Crisp Obsidian Hellgate Archway Rising From the Ground!
        const gateW = 54 * gateEase;
        const gateH = 92 * gateEase;
        if (gateH > 6) {
          // Deep luminous abyssal doorway core
          const doorG = ctx.createRadialGradient(0, -gateH * 0.42, 4, 0, -gateH * 0.42, gateW * 0.85);
          doorG.addColorStop(0, '#f5d0fe');
          doorG.addColorStop(0.32, '#a855f7');
          doorG.addColorStop(0.68, '#4c1d95');
          doorG.addColorStop(1, '#090414');
          ctx.fillStyle = doorG;
          ctx.beginPath();
          ctx.moveTo(-gateW * 0.62, 6);
          ctx.lineTo(-gateW * 0.62, -gateH * 0.56);
          ctx.quadraticCurveTo(0, -gateH * 1.12, gateW * 0.62, -gateH * 0.56);
          ctx.lineTo(gateW * 0.62, 6);
          ctx.closePath();
          ctx.fill();

          // Swirling concentric vortex rings spinning inside the open doorway
          ctx.save();
          ctx.translate(0, -gateH * 0.42);
          ctx.scale(0.82, 1.12);
          for (let vr = 0; vr < 3; vr++) {
            ctx.save();
            ctx.rotate(state.elapsedTime * (4.5 + vr * 2.2) * (vr % 2 === 0 ? 1 : -1));
            ctx.strokeStyle = vr % 2 === 0 ? 'rgba(240, 171, 252, 0.92)' : 'rgba(74, 222, 128, 0.88)';
            ctx.lineWidth = 2.6 - vr * 0.4;
            ctx.beginPath();
            ctx.arc(0, 0, gateW * (0.48 - vr * 0.12), 0, Math.PI * 1.45);
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();

          // Sharp Dark-Inked Beveled Obsidian Archway & Horned Pillars
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 2.8;
          ctx.lineJoin = 'round';

          // Crown Arch Keystone
          ctx.fillStyle = '#27203d';
          ctx.beginPath();
          ctx.moveTo(-gateW * 0.72, -gateH * 0.54);
          ctx.quadraticCurveTo(0, -gateH * 1.24, gateW * 0.72, -gateH * 0.54);
          ctx.lineTo(gateW * 0.56, -gateH * 0.54);
          ctx.quadraticCurveTo(0, -gateH * 1.04, -gateW * 0.56, -gateH * 0.54);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Glowing diamond keystone gem at arch apex
          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.moveTo(0, -gateH * 0.96);
          ctx.lineTo(6 * gateEase, -gateH * 0.84);
          ctx.lineTo(0, -gateH * 0.72);
          ctx.lineTo(-6 * gateEase, -gateH * 0.84);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Twin Horned Obsidian Stone Pillars + Stone Block Masonry + Carved Runes
          for (const side of [-1, 1]) {
            const pGrad = ctx.createLinearGradient(side * gateW * 0.5, 0, side * gateW, 0);
            pGrad.addColorStop(0, '#312e81');
            pGrad.addColorStop(0.55, '#1e1b2e');
            pGrad.addColorStop(1, '#0f0c1a');
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.moveTo(side * gateW * 0.98, 8);
            ctx.lineTo(side * gateW * 0.88, -gateH * 0.76);
            ctx.lineTo(side * gateW * 1.22, -gateH * 1.08);
            ctx.lineTo(side * gateW * 0.64, -gateH * 0.7);
            ctx.lineTo(side * gateW * 0.56, 8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Crisp glowing fel-green & violet runes along each pillar
            for (const ry of [0.22, 0.46]) {
              ctx.fillStyle = ry < 0.3 ? '#4ade80' : '#e879f9';
              ctx.beginPath();
              ctx.arc(side * gateW * 0.76, -gateH * ry, 3.0 * gateEase, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // 3. Crisp Tractor Tethers & Spiraling Suction Wind Streams Pulling Units Into the Doorway!
        if (progress >= 0.08 && progress < 0.84) {
          if (fx.points && fx.points.length > 0) {
            for (let v = 0; v < fx.points.length; v++) {
              const vp = fx.points[v];
              const ox = vp.x - x;
              const oy = vp.y - y;
              const suckP = Math.max(0, Math.min(1, (progress - 0.1 - v * 0.06) / 0.52));
              if (suckP >= 0.96) continue;
              const easeS = Math.pow(suckP, 1.45);
              const curVx = ox * (1 - easeS);
              const curVy = oy * (1 - easeS) - 16 * easeS;

              ctx.strokeStyle = `rgba(74, 222, 128, ${(1 - easeS) * 0.92})`;
              ctx.lineWidth = 2.6 * (1 - easeS * 0.5);
              ctx.beginPath();
              ctx.moveTo(0, -gateH * 0.4);
              ctx.quadraticCurveTo(curVx * 0.45, curVy - 20, curVx, curVy);
              ctx.stroke();
            }
          }
        }

        // 4. Crisp Closing Seal Ring When the Hellgate Vanishes!
        if (progress >= 0.82) {
          const closeP = (progress - 0.82) / 0.18;
          ctx.strokeStyle = `rgba(216, 180, 254, ${1 - closeP})`;
          ctx.lineWidth = 3.8 * (1 - closeP * 0.5);
          ctx.beginPath();
          ctx.ellipse(0, 2, r * 0.36 * (1 - closeP * 0.75), r * 0.2 * (1 - closeP * 0.75), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'boulder_shatter') {
        // Arcane Boulder Impact: boulder shatters on impact and scattered rock/crystal shrapnel remains for 7s!
        const { x, y } = fx.position;
        const r = Math.max(48, fx.radius);
        const elapsed = progress * fx.duration;
        const fade = elapsed > fx.duration - 0.8 ? Math.max(0, (fx.duration - elapsed) / 0.8) : 1;

        ctx.save();
        ctx.translate(x, y);

        // 1) Initial boulder-crush flash (0..0.24s) & dark shattered crater
        if (elapsed < 0.24) {
          const flashA = 1 - elapsed / 0.24;
          const flashGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.55);
          flashGrad.addColorStop(0, `rgba(253, 244, 255, ${0.95 * flashA})`);
          flashGrad.addColorStop(0.45, `rgba(217, 70, 239, ${0.75 * flashA})`);
          flashGrad.addColorStop(1, 'rgba(126, 34, 206, 0)');
          ctx.fillStyle = flashGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.58, r * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ground crater & radiating fracture cracks (persist with fade)
        ctx.fillStyle = `rgba(18, 14, 26, ${0.52 * fade})`;
        ctx.beginPath();
        ctx.ellipse(0, 2, r * 0.36, r * 0.19, 0, 0, Math.PI * 2);
        ctx.fill();

        const crackGrow = Math.min(1, elapsed / 0.2);
        for (let c = 0; c < 8; c++) {
          const ca = (c / 8) * Math.PI * 2 + 0.18;
          const clen = r * (0.38 + (c % 2) * 0.18) * crackGrow;
          const mx = Math.cos(ca) * clen * 0.52;
          const my = Math.sin(ca) * clen * 0.52 * 0.56;
          const ex = Math.cos(ca + 0.1) * clen;
          const ey = Math.sin(ca + 0.1) * clen * 0.56;
          ctx.strokeStyle = `rgba(15, 12, 22, ${0.8 * fade})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = `rgba(232, 121, 249, ${0.65 * fade})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // 2) Expanding seismic dust & amethyst shockwave rings (0..0.48s)
        const ringT = Math.min(1, elapsed / 0.48);
        if (ringT < 1) {
          const ringA = 1 - ringT;
          ctx.strokeStyle = `rgba(216, 180, 254, ${ringA * 0.85})`;
          ctx.lineWidth = 3.6 * (1 - ringT * 0.65);
          ctx.beginPath();
          ctx.ellipse(0, 0, r * (0.22 + ringT * 0.88), r * (0.12 + ringT * 0.48), 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(120, 113, 130, ${ringA * 0.55})`;
          ctx.lineWidth = 5 * (1 - ringT * 0.5);
          ctx.beginPath();
          ctx.ellipse(0, 2, r * (0.18 + ringT * 0.72), r * (0.1 + ringT * 0.38), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 3) 18 jagged rock & crystal shrapnel pieces: scatter in 0..0.78s, then remain on the ground for the full 7s!
        const shardCount = 18;
        const travelT = Math.min(1, elapsed / 0.78);
        for (let i = 0; i < shardCount; i++) {
          const seed = (i * 137.508) % 360;
          const angle = (i / shardCount) * Math.PI * 2 + Math.sin(seed) * 0.16;
          const speedScale = 0.62 + ((i * 7) % 5) * 0.13; // 0.62 .. 1.14
          const easeOut = 1 - Math.pow(1 - travelT, 2.2);
          const dist = r * speedScale * easeOut;

          // Parabolic arc with a small secondary ground bounce at t > 0.68, settling at arcZ = 0 when travelT === 1
          let arcZ = 0;
          if (travelT < 0.68) {
            const u = travelT / 0.68;
            arcZ = Math.sin(u * Math.PI) * (24 + (i % 4) * 9);
          } else if (travelT < 1) {
            const u = (travelT - 0.68) / 0.32;
            arcZ = Math.sin(u * Math.PI) * (7 + (i % 3) * 2.5);
          }

          const sx = Math.cos(angle) * dist;
          const syGround = Math.sin(angle) * dist * 0.56;
          const sy = syGround - arcZ;
          const size = 4.2 + (i % 3) * 1.9;
          const rot = angle + travelT * (i % 2 === 0 ? 7.5 : -6.8);

          // Ground shadow under flying/settled shard
          ctx.fillStyle = `rgba(10, 8, 16, ${0.42 * fade})`;
          ctx.beginPath();
          ctx.ellipse(sx, syGround + 2, size * 0.75, size * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          if (i % 3 === 1) {
            // Razor amethyst crystal shard
            ctx.fillStyle = `rgba(232, 121, 249, ${fade})`;
            ctx.strokeStyle = `rgba(253, 244, 255, ${0.9 * fade})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, -size * 1.35);
            ctx.lineTo(size * 0.72, 0);
            ctx.lineTo(0, size * 0.95);
            ctx.lineTo(-size * 0.72, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            // Jagged chiseled granite-obsidian rock fragment (matching Terrak's rock palette)
            ctx.fillStyle = i % 2 === 0 ? `rgba(72, 67, 84, ${fade})` : `rgba(48, 44, 58, ${fade})`;
            ctx.strokeStyle = `rgba(18, 15, 24, ${fade})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-size * 0.95, -size * 0.45);
            ctx.lineTo(size * 0.25, -size * 0.95);
            ctx.lineTo(size * 1.05, -size * 0.1);
            ctx.lineTo(size * 0.45, size * 0.82);
            ctx.lineTo(-size * 0.72, size * 0.62);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Subtle chiseled bevel highlight on fragment
            ctx.strokeStyle = `rgba(150, 144, 166, ${0.55 * fade})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-size * 0.75, -size * 0.35);
            ctx.lineTo(size * 0.2, -size * 0.76);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.restore();
      } else if (fx.kind === 'vines') {
        // Detailed vines growing from Ranger tower & ensnaring target zone
        drawWrithingVineSnare(
          ctx,
          fx.position.x,
          fx.position.y,
          fx.radius,
          progress,
          fx.elapsed,
          fx.sourcePos?.x,
          fx.sourcePos?.y,
        );
      } else if (fx.kind === 'teleport') {
        const r = fx.radius * (0.3 + 0.7 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 70, 239, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (fx.kind === 'zombie_revive') {
        const pulse = 0.88 + 0.12 * Math.sin(fx.elapsed * 9);
        const r = fx.radius * pulse;
        ctx.save();
        ctx.translate(fx.position.x, fx.position.y);

        // Dark necromantic grave aura
        ctx.beginPath();
        ctx.ellipse(0, 4, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(16, 185, 129, ${0.14 + 0.14 * progress})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + 0.4 * progress})`;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 3-second countdown progress arc
        ctx.beginPath();
        ctx.ellipse(
          0,
          4,
          r * 1.2,
          r * 0.72,
          0,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * progress,
        );
        ctx.strokeStyle = '#a7f3d0';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Rising soul wisps & bone-green glow
        for (let i = 0; i < 4; i++) {
          const angle = fx.elapsed * 3.2 + (i * Math.PI) / 2;
          const wx = Math.cos(angle) * r * 0.65;
          const wy = 4 + Math.sin(angle) * r * 0.35 - progress * 14;
          ctx.beginPath();
          ctx.arc(wx, wy, 2.2 + progress * 1.2, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 231, 183, 0.85)' : 'rgba(192, 132, 252, 0.8)';
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 'quake_slam') {
        // High-craft Tectonic Earthquake: jagged glowing fissures + erupting inked rock/crystal shards + 2.5D shockwave
        const cx = fx.position.x;
        const cy = fx.position.y;
        const isWhiteQuake = fx.color === '#f8fafc' || fx.color === '#ffffff';
        const isTerrakQuake = fx.color === '#e879f9' || fx.color === '#c084fc';
        const mainCol = isWhiteQuake ? '#f8fafc' : isTerrakQuake ? '#c084fc' : '#ef4444';
        const ease = 1 - Math.pow(1 - progress, 2.4);
        const fade = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

        // 1. 9 jagged radiating ground fissures (dark obsidian trench + glowing inner vein)
        for (let i = 0; i < 9; i++) {
          const ang = (i / 9) * Math.PI * 2 + 0.18;
          const crackLen = fx.radius * (0.62 + (i % 3) * 0.14) * Math.min(1, ease * 1.25);
          const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
          let px = cx;
          let py = cy;
          for (let s = 1; s <= 4; s++) {
            const jitter = Math.sin(i * 4.7 + s * 2.3) * 0.34;
            px += Math.cos(ang + jitter) * (crackLen / 4);
            py += Math.sin(ang + jitter) * (crackLen / 4) * 0.58;
            pts.push({ x: px, y: py });
          }
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
          ctx.strokeStyle = mainCol;
          ctx.lineWidth = 2.8 * (1 - progress * 0.35);
          ctx.stroke();
          ctx.restore();
        }

        // 2. 10 erupting obsidian boulders & crystal spikes popping along the quake area (no outlines/rings)
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 + 0.35;
          const distR = fx.radius * (0.28 + (i % 3) * 0.22) * (0.35 + 0.65 * ease);
          const hop = Math.sin(Math.min(1, progress * 1.15) * Math.PI) * (18 + (i % 3) * 10);
          const sx = cx + Math.cos(ang) * distR;
          const sy = cy + Math.sin(ang) * distR * 0.58 - hop;
          const sc = (0.7 + (i % 3) * 0.22) * (1 - progress * 0.25);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + progress * (i % 2 === 0 ? 3.2 : -3.2));
          ctx.scale(sc, sc);
          ctx.globalAlpha = fade;
          ctx.fillStyle = '#33293e';
          ctx.beginPath();
          ctx.moveTo(-8, -1);
          ctx.lineTo(-4, -8);
          ctx.lineTo(5, -6);
          ctx.lineTo(8, 2);
          ctx.lineTo(2, 8);
          ctx.lineTo(-6, 6);
          ctx.closePath();
          ctx.fill();
          // Glowing crystal spike on shard
          ctx.fillStyle = mainCol;
          ctx.beginPath();
          ctx.moveTo(-2, -4);
          ctx.lineTo(2, -13);
          ctx.lineTo(4, -3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (fx.kind === 'hammer_shockwave') {
        // Baldur Shield Slam: light-yellow ground fissures with warm shadow + flying granite-gold shards (no shockwave rings)
        const cx = fx.position.x;
        const cy = fx.position.y;
        const ease = 1 - Math.pow(1 - progress, 2.5);
        const fade = progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1;

        // 7 radiating ground cracks with dark umber shadow + soft light-yellow highlight
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2 + 0.3;
          const len = fx.radius * (0.55 + (i % 2) * 0.2) * Math.min(1, ease * 1.3);
          let px = cx;
          let py = cy;
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          for (let s = 1; s <= 3; s++) {
            const j = Math.sin(i * 5.1 + s * 2.1) * 0.32;
            px += Math.cos(ang + j) * (len / 3);
            py += Math.sin(ang + j) * (len / 3) * 0.58;
            ctx.lineTo(px, py);
          }
          ctx.strokeStyle = '#1c140d';
          ctx.lineWidth = 6.0 * (1 - progress * 0.35);
          ctx.stroke();
          ctx.strokeStyle = '#a16207';
          ctx.lineWidth = 3.6 * (1 - progress * 0.35);
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.8 * (1 - progress * 0.35);
          ctx.stroke();
          ctx.restore();
        }

        // 8 flying inked granite-gold debris chunks
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.15;
          const distR = fx.radius * (0.24 + (i % 3) * 0.2) * (0.3 + 0.7 * ease);
          const hop = Math.sin(Math.min(1, progress * 1.15) * Math.PI) * (16 + (i % 3) * 8);
          const sx = cx + Math.cos(ang) * distR;
          const sy = cy + Math.sin(ang) * distR * 0.58 - hop;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + progress * 3.4);
          ctx.globalAlpha = fade;
          ctx.fillStyle = i % 2 === 0 ? '#64748b' : '#475569';
          ctx.beginPath();
          ctx.moveTo(-6, -2);
          ctx.lineTo(0, -7);
          ctx.lineTo(6, -1);
          ctx.lineTo(3, 6);
          ctx.lineTo(-4, 5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#60a5fa';
          ctx.beginPath();
          ctx.arc(0, -1, 2.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (fx.kind === 'leaf_storm') {
        // 2.5D Arcane-Gale Razor Leaf Storm (Ignis Slate-Violet & Cyan Mana Currents + Painterly Forest Razor Leaves)
        const start = fx.position;
        const center = fx.endPosition ?? fx.position;
        const r = fx.radius;
        const fadeIn = Math.min(1, progress / 0.12);
        const fadeOut = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
        const stormAlpha = fadeIn * fadeOut;
        const scatter = progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
        const spinTime = progress * 7.8;

        const drawLeafBlade = (
          lx: number,
          ly: number,
          rot: number,
          len: number,
          wid: number,
          fillMain: string,
          fillLight: string,
          alpha: number,
        ) => {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.translate(lx, ly);
          ctx.rotate(rot);

          ctx.beginPath();
          ctx.moveTo(-len * 0.58, 0);
          ctx.quadraticCurveTo(-len * 0.08, -wid, len * 0.62, 0);
          ctx.quadraticCurveTo(-len * 0.08, wid, -len * 0.58, 0);
          ctx.closePath();
          ctx.fillStyle = fillMain;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(-len * 0.55, 0);
          ctx.quadraticCurveTo(-len * 0.06, -wid * 0.9, len * 0.58, 0);
          ctx.closePath();
          ctx.fillStyle = fillLight;
          ctx.fill();

          ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(-len * 0.44, 0);
          ctx.lineTo(len * 0.42, 0);
          ctx.stroke();
          ctx.restore();
        };

        // 1. Sweeping Arcane-Gale Stream & Flying Razor Leaves from Ignis Staff -> Vortex Center
        const dx = center.x - start.x;
        const dy = center.y - start.y;
        const pathLen = Math.hypot(dx, dy);
        if (pathLen > 14 && progress < 0.62) {
          const streamAlpha = Math.sin(Math.min(1, progress / 0.62) * Math.PI);
          const ux = dx / pathLen;
          const uy = dy / pathLen;
          const px = -uy;
          const py = ux;
          const gustAngle = Math.atan2(dy, dx);

          // 3 sinuous arcane-cyan, violet & sage-emerald wind ribbons
          const streamCols = ['#38bdf8', '#c084fc', '#34d399'];
          for (let w = 0; w < 3; w++) {
            const lane = (w - 1) * 14;
            const headT = Math.min(1, progress * 2.5 - w * 0.06);
            const tailT = Math.max(0, headT - 0.55);
            if (headT <= 0.02) continue;
            ctx.save();
            ctx.strokeStyle = streamCols[w];
            ctx.globalAlpha = streamAlpha * (w === 1 ? 0.65 : 0.48);
            ctx.lineWidth = w === 1 ? 3.0 : 2.1;
            ctx.lineCap = 'round';
            ctx.beginPath();
            const segs = 12;
            for (let s = 0; s <= segs; s++) {
              const frac = tailT + ((headT - tailT) * s) / segs;
              const wave = Math.sin(frac * 10 - progress * 26 + w * 2.1) * (9 + frac * 11);
              const wx = start.x + dx * frac + px * (lane * (0.4 + frac * 0.8) + wave);
              const wy = start.y + dy * frac + py * (lane * (0.4 + frac * 0.8) + wave);
              if (s === 0) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
            ctx.stroke();
            ctx.restore();
          }

          const leafPalette: Array<[string, string]> = [
            ['#064e3b', '#10b981'],
            ['#134e4a', '#2dd4bf'],
            ['#3b0764', '#a855f7'],
            ['#1e293b', '#38bdf8'],
          ];
          for (let i = 0; i < 14; i++) {
            const delay = (i / 14) * 0.24;
            const lfT = (progress - delay) / 0.36;
            if (lfT <= 0 || lfT >= 1.05) continue;
            const clampedT = Math.min(1, lfT);
            const spread = Math.sin(i * 2.4 + clampedT * 7) * (11 + clampedT * 24);
            const lx = start.x + dx * clampedT + px * spread;
            const ly = start.y + dy * clampedT + py * spread - Math.sin(clampedT * Math.PI) * 14;
            const [cMain, cLight] = leafPalette[i % leafPalette.length];
            const spinRot = gustAngle + Math.sin(progress * 24 + i * 1.7) * 0.75 + i * 0.4;
            drawLeafBlade(lx, ly, spinRot, 13 + (i % 3) * 2.8, 4.4 + (i % 2) * 1.1, cMain, cLight, streamAlpha * 0.94);
          }
        }

        // 2. 2.5D Perspective Ground Arcane-Gale Vortex & Slate Rune Ring
        const easeGrow = 1 - Math.pow(1 - Math.min(1, progress / 0.22), 2.5);
        const curR = r * (0.35 + 0.65 * easeGrow + scatter * 0.28);

        ctx.save();
        ctx.translate(center.x, center.y);

        ctx.save();
        ctx.scale(1, 0.56);
        const groundGrad = ctx.createRadialGradient(0, 0, curR * 0.08, 0, 0, curR * 1.02);
        groundGrad.addColorStop(0, `rgba(168, 85, 247, ${stormAlpha * 0.3})`);
        groundGrad.addColorStop(0.5, `rgba(20, 184, 166, ${stormAlpha * 0.22})`);
        groundGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = groundGrad;
        ctx.beginPath();
        ctx.arc(0, 0, curR * 1.02, 0, Math.PI * 2);
        ctx.fill();

        // Subtle rotating arcane sigil ring on the ground plane
        ctx.rotate(spinTime * 0.32);
        ctx.strokeStyle = `rgba(192, 132, 252, ${stormAlpha * 0.45})`;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([12, 9]);
        ctx.beginPath();
        ctx.arc(0, 0, curR * 0.86, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // 3. Multi-Tiered Ascending 3D Cyclone Wind Ribbons (ground -> y = -68)
        for (let tier = 0; tier < 4; tier++) {
          const tierFrac = tier / 3;
          const tierY = -tierFrac * 64 - scatter * 22;
          const tierR = curR * (0.5 + tierFrac * 0.44);
          const rotOff = spinTime * (1.5 + tier * 0.22) + tier * 1.65;

          ctx.save();
          ctx.translate(0, tierY);
          ctx.scale(1, 0.54);
          ctx.lineCap = 'round';
          for (let arm = 0; arm < 2; arm++) {
            const a0 = rotOff + arm * Math.PI;
            ctx.strokeStyle = tier % 2 === 0 ? '#5eead4' : '#c084fc';
            ctx.globalAlpha = stormAlpha * (0.56 - tierFrac * 0.14);
            ctx.lineWidth = (4.0 - tierFrac * 1.2) * (1 - scatter * 0.4);
            ctx.beginPath();
            ctx.arc(0, 0, tierR, a0, a0 + Math.PI * 0.72);
            ctx.stroke();

            ctx.strokeStyle = '#38bdf8';
            ctx.globalAlpha = stormAlpha * 0.38;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, tierR * 0.84, a0 + 0.35, a0 + Math.PI * 0.95);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 4. Crisp Silver-Arcane Razor Wind-Slice Crescents Cutting Inside the Storm
        for (let sl = 0; sl < 5; sl++) {
          const slPhase = (progress * 3.1 + sl * 0.21) % 1;
          const slAlpha = Math.sin(slPhase * Math.PI) * stormAlpha * 0.82;
          if (slAlpha < 0.05) continue;
          const slAng = sl * 1.28 + spinTime * 0.85;
          const slDist = curR * (0.3 + (sl % 3) * 0.26);
          const slX = Math.cos(slAng) * slDist;
          const slY = Math.sin(slAng) * slDist * 0.54 - (sl % 4) * 14 - 8;
          ctx.save();
          ctx.translate(slX, slY);
          ctx.rotate(slAng + Math.PI * 0.5);
          ctx.strokeStyle = sl % 2 === 0 ? `rgba(224, 242, 254, ${slAlpha})` : `rgba(233, 213, 255, ${slAlpha})`;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, 18 + slPhase * 10, -0.65, 0.65);
          ctx.stroke();
          ctx.restore();
        }

        // 5. 36 Individually Animated Depth-Sorted Razor Leaves Orbiting in a 3D Helical Tornado
        const leafColors: Array<[string, string]> = [
          ['#064e3b', '#10b981'],
          ['#134e4a', '#2dd4bf'],
          ['#3b0764', '#a855f7'],
          ['#1e293b', '#38bdf8'],
        ];
        const orbitingLeaves: Array<{
          x: number;
          y: number;
          depth: number;
          rot: number;
          len: number;
          wid: number;
          cMain: string;
          cLight: string;
          trailAng: number;
          hasStreak: boolean;
        }> = [];

        for (let i = 0; i < 36; i++) {
          const seed = i * 1.6180339;
          const hFrac = ((i / 36) + progress * 0.62) % 1;
          const orbitSpeed = 4.8 + (i % 5) * 0.95;
          const ang = seed * Math.PI * 2 + progress * orbitSpeed * Math.PI * 0.55;
          const radFactor = 0.28 + hFrac * 0.68 + Math.sin(i * 3.1) * 0.14 + scatter * 0.55;
          const orbitR = curR * radFactor;
          const depth = Math.sin(ang);
          const lx = Math.cos(ang) * orbitR;
          const ly = depth * orbitR * 0.54 - hFrac * 78 - scatter * (18 + (i % 4) * 10);
          const tangentAng = Math.atan2(Math.cos(ang) * 0.54, -Math.sin(ang));
          const tumble = Math.sin(progress * 20 + i * 2.1) * 0.55;
          const depthScale = 0.76 + (depth + 1) * 0.22;
          const [cMain, cLight] = leafColors[i % leafColors.length];

          orbitingLeaves.push({
            x: lx,
            y: ly,
            depth,
            rot: tangentAng + tumble,
            len: (12 + (i % 4) * 2.6) * depthScale,
            wid: (4.0 + (i % 3) * 0.85) * depthScale,
            cMain,
            cLight,
            trailAng: tangentAng,
            hasStreak: i % 3 === 0,
          });
        }

        orbitingLeaves.sort((a, b) => a.depth - b.depth);
        for (const lf of orbitingLeaves) {
          const lfAlpha = stormAlpha * (lf.depth < 0 ? 0.68 : 0.96);
          if (lf.hasStreak) {
            ctx.save();
            ctx.globalAlpha = lfAlpha * 0.42;
            ctx.strokeStyle = lf.cLight;
            ctx.lineWidth = 1.9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(lf.x, lf.y);
            ctx.lineTo(lf.x - Math.cos(lf.trailAng) * 17, lf.y - Math.sin(lf.trailAng) * 11);
            ctx.stroke();
            ctx.restore();
          }
          drawLeafBlade(lf.x, lf.y, lf.rot, lf.len, lf.wid, lf.cMain, lf.cLight, lfAlpha);
        }

        // 6. Rising Arcane-Cyan & Emerald Mana Motes
        for (let m = 0; m < 14; m++) {
          const mFrac = (progress * 1.4 + m * 0.13) % 1;
          const mAng = m * 2.3 + spinTime * 0.9;
          const mR = curR * (0.2 + (m % 5) * 0.19);
          const mx = Math.cos(mAng) * mR;
          const my = Math.sin(mAng) * mR * 0.54 - mFrac * 84;
          ctx.globalAlpha = stormAlpha * Math.sin(mFrac * Math.PI) * 0.85;
          ctx.fillStyle = m % 2 === 0 ? '#c084fc' : '#5eead4';
          ctx.beginPath();
          ctx.arc(mx, my, 2.1 + (m % 2) * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 'acid_flask_throw') {
        // Bron Acid Flask: Shaded spinning glass flask w/ sloshing liquid & brass collar -> 2.5D splash tendrils, shards & bubbling acid pool (no hard ring!)
        const start = fx.position;
        const end = fx.endPosition ?? fx.position;
        const flightEnd = 0.42;
        if (progress < flightEnd) {
          const ft = progress / flightEnd;
          const bx = start.x + (end.x - start.x) * ft;
          const by = start.y - 22 + (end.y - (start.y - 22)) * ft - Math.sin(ft * Math.PI) * 68;

          // Ground shadow ellipse tracking the flask
          const shScale = 0.45 + 0.55 * (1 - Math.sin(ft * Math.PI));
          ctx.fillStyle = 'rgba(10, 20, 12, 0.28)';
          ctx.beginPath();
          ctx.ellipse(bx, start.y + (end.y - start.y) * ft, 8 * shScale, 4.5 * shScale, 0, 0, Math.PI * 2);
          ctx.fill();

          // 8 soft radial-gradient emerald vapor puffs trailing behind
          for (let tr = 8; tr >= 1; tr--) {
            const pft = Math.max(0, ft - tr * 0.038);
            const driftX = Math.sin(ft * 16 + tr * 1.3) * (1.2 + tr * 0.45);
            const tx = start.x + (end.x - start.x) * pft + driftX;
            const ty = start.y - 22 + (end.y - (start.y - 22)) * pft - Math.sin(pft * Math.PI) * 68 - tr * 1.3;
            const trRad = 4.2 + tr * 0.85;
            const tAlpha = (1 - tr / 9.5) * 0.58;
            const tg = ctx.createRadialGradient(tx, ty, 0.6, tx, ty, trRad);
            tg.addColorStop(0, `rgba(217, 249, 157, ${tAlpha})`);
            tg.addColorStop(0.52, `rgba(74, 222, 128, ${tAlpha * 0.72})`);
            tg.addColorStop(1, 'rgba(21, 128, 61, 0)');
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.arc(tx, ty, trRad, 0, Math.PI * 2);
            ctx.fill();
          }

          // Detailed spinning shaded alchemical glass flask
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(ft * Math.PI * 4.4);
          // Outer soft emerald glow
          const halo = ctx.createRadialGradient(0, 2, 2, 0, 2, 15);
          halo.addColorStop(0, 'rgba(134, 239, 172, 0.65)');
          halo.addColorStop(1, 'rgba(34, 197, 94, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 2, 15, 0, Math.PI * 2);
          ctx.fill();

          // Round shaded glass bulb
          const glassG = ctx.createRadialGradient(-2.6, 0.5, 1.2, 0, 3, 8.6);
          glassG.addColorStop(0, '#ecfccb');
          glassG.addColorStop(0.45, '#4ade80');
          glassG.addColorStop(0.85, '#15803d');
          glassG.addColorStop(1, '#052e16');
          ctx.fillStyle = glassG;
          ctx.strokeStyle = '#14110f';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 3, 8.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Sloshing inner liquid wave clipped inside bulb
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 3, 6.7, 0, Math.PI * 2);
          ctx.clip();
          const slosh = Math.sin(ft * Math.PI * 8) * 0.25;
          ctx.rotate(slosh);
          ctx.fillStyle = 'rgba(190, 242, 100, 0.85)';
          ctx.fillRect(-9, 1.5, 18, 10);
          ctx.restore();

          // Curved glass specular highlight
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 3, 5.4, Math.PI * 1.12, Math.PI * 1.48);
          ctx.stroke();

          // Glass neck, brass collar & cork stopper
          ctx.fillStyle = '#dcfce7';
          ctx.strokeStyle = '#14110f';
          ctx.lineWidth = 1.4;
          ctx.fillRect(-2.8, -7.8, 5.6, 4.8);
          ctx.strokeRect(-2.8, -7.8, 5.6, 4.8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-3.6, -5.2, 7.2, 2.2);
          ctx.strokeRect(-3.6, -5.2, 7.2, 2.2);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(-2.3, -10.8, 4.6, 3.2);
          ctx.strokeRect(-2.3, -10.8, 4.6, 3.2);
          ctx.restore();
        } else {
          // Bottle Shatter -> Soft feathered acid pool, 8 arcing 2.5D tendrils, 14 shards, 14 glossy bubbles & vapor curls!
          const st = (progress - flightEnd) / (1 - flightEnd);
          const fade = st > 0.65 ? Math.max(0, 1 - (st - 0.65) / 0.35) : 1;
          const spreadR = fx.radius * (0.28 + Math.min(1, st * 1.55) * 0.72);

          ctx.save();
          ctx.translate(end.x, end.y);

          // 1. Feathered perspective-tilted (0.62) radial-gradient acid pool (no hard outer ring!)
          ctx.save();
          ctx.scale(1, 0.62);
          const chemGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, spreadR);
          chemGrad.addColorStop(0, `rgba(217, 249, 157, ${(0.68 * fade).toFixed(3)})`);
          chemGrad.addColorStop(0.38, `rgba(74, 222, 128, ${(0.56 * fade).toFixed(3)})`);
          chemGrad.addColorStop(0.75, `rgba(21, 128, 61, ${(0.32 * fade).toFixed(3)})`);
          chemGrad.addColorStop(1, 'rgba(5, 46, 22, 0)');
          ctx.fillStyle = chemGrad;
          ctx.beginPath();
          ctx.arc(0, 0, spreadR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 2. 8 arcing 2.5D splash tendrils erupting outward from shatter point
          if (st < 0.68) {
            const tp = st / 0.68;
            const tFade = 1 - tp;
            for (let tIdx = 0; tIdx < 8; tIdx++) {
              const ta = (tIdx / 8) * Math.PI * 2 + 0.22;
              const td = spreadR * (0.35 + tp * 0.78);
              const tx = Math.cos(ta) * td;
              const ty = Math.sin(ta) * td * 0.62;
              const archH = Math.sin(tp * Math.PI) * (24 + (tIdx % 3) * 10);
              ctx.strokeStyle = tIdx % 2 === 0
                ? `rgba(190, 242, 100, ${(0.86 * tFade).toFixed(3)})`
                : `rgba(74, 222, 128, ${(0.82 * tFade).toFixed(3)})`;
              ctx.lineWidth = (4.2 - tp * 2.4);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(0, -4);
              ctx.quadraticCurveTo(tx * 0.52, ty * 0.52 - archH, tx, ty);
              ctx.stroke();
            }
          }

          // 3. Rising emerald vapor curls from the acid puddle
          for (let w = 0; w < 6; w++) {
            const wa = (w / 6) * Math.PI * 2 + st * 1.4;
            const wr = spreadR * (0.2 + (w % 3) * 0.22);
            const wx = Math.cos(wa) * wr + Math.sin(st * 6 + w) * 6;
            const wy = Math.sin(wa) * wr * 0.62 - st * (24 + (w % 2) * 12);
            const wRad = (10 + (w % 2) * 5) * (0.65 + st * 0.7);
            const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, wRad);
            wg.addColorStop(0, `rgba(187, 247, 208, ${(0.36 * fade).toFixed(3)})`);
            wg.addColorStop(1, 'rgba(21, 128, 61, 0)');
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(wx, wy, wRad, 0, Math.PI * 2);
            ctx.fill();
          }

          // 4. 14 popping glossy chemical bubbles with white specular highlight
          for (let b = 0; b < 14; b++) {
            const ba = b * 1.73 + st * 1.8;
            const br = spreadR * (0.14 + ((b * 0.19) % 0.76));
            const bx = Math.cos(ba) * br;
            const by = Math.sin(ba) * br * 0.62 - st * (12 + (b % 3) * 6);
            const brad = (2.4 + (b % 3) * 1.3) * Math.sin(Math.min(1, st * 1.15 + (b % 4) * 0.12) * Math.PI);
            if (brad > 0.6) {
              ctx.fillStyle = b % 2 === 0 ? `rgba(217, 249, 157, ${(0.88 * fade).toFixed(3)})` : `rgba(74, 222, 128, ${(0.86 * fade).toFixed(3)})`;
              ctx.strokeStyle = `rgba(5, 46, 22, ${(0.72 * fade).toFixed(3)})`;
              ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.arc(bx, by, brad, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = `rgba(255, 255, 255, ${(0.88 * fade).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(bx - brad * 0.3, by - brad * 0.3, Math.max(0.7, brad * 0.28), 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 5. 14 flying translucent glass shards from the shattered flask
          if (st < 0.78) {
            const shardFade = 1 - st / 0.78;
            for (let sh = 0; sh < 14; sh++) {
              const sa = (sh / 14) * Math.PI * 2 + (sh % 2) * 0.22;
              const sd = 12 + st * (48 + (sh % 3) * 18);
              const sx = Math.cos(sa) * sd;
              const sy = Math.sin(sa) * sd * 0.62 - Math.sin((st / 0.78) * Math.PI) * (20 + (sh % 4) * 6);
              ctx.save();
              ctx.translate(sx, sy);
              ctx.rotate(sa + st * (6 + (sh % 3) * 2.5));
              ctx.fillStyle = sh % 3 === 0
                ? `rgba(236, 252, 203, ${(0.92 * shardFade).toFixed(3)})`
                : `rgba(187, 247, 208, ${(0.88 * shardFade).toFixed(3)})`;
              ctx.strokeStyle = `rgba(20, 17, 15, ${(0.78 * shardFade).toFixed(3)})`;
              ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.moveTo(-4.2, -1.8);
              ctx.lineTo(4.2, 0.2);
              ctx.lineTo(-0.8, 3.6);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }
          ctx.restore();
        }
      } else if (fx.kind === 'vitality_aura') {
        // Bron Vitality Elixir: Tilted (0.62) golden-emerald pool, double harmonic wave ripples, 2.5D double-helix ribbons & 16 '+' motes!
        const cx = fx.position.x;
        const cy = fx.position.y;
        const r = fx.radius;
        const fade = 1 - progress;
        const tilt = 0.62;

        ctx.save();
        ctx.translate(cx, cy);

        // 1. Perspective-tilted golden-emerald radiant aura pool
        ctx.save();
        ctx.scale(1, tilt);
        const curR = r * (0.4 + progress * 0.6);
        const auraG = ctx.createRadialGradient(0, 0, 6, 0, 0, curR);
        auraG.addColorStop(0, `rgba(254, 249, 195, ${(0.58 * fade).toFixed(3)})`);
        auraG.addColorStop(0.45, `rgba(250, 204, 21, ${(0.36 * fade).toFixed(3)})`);
        auraG.addColorStop(0.78, `rgba(74, 222, 128, ${(0.24 * fade).toFixed(3)})`);
        auraG.addColorStop(1, 'rgba(34, 197, 94, 0)');
        ctx.fillStyle = auraG;
        ctx.beginPath();
        ctx.arc(0, 0, curR, 0, Math.PI * 2);
        ctx.fill();

        // Double harmonic elliptical wave ripples
        for (let ring = 0; ring < 2; ring++) {
          const rp = Math.max(0, Math.min(1, progress * 1.18 - ring * 0.18));
          if (rp <= 0) continue;
          ctx.strokeStyle = ring === 0
            ? `rgba(250, 204, 21, ${((1 - rp) * 0.92).toFixed(3)})`
            : `rgba(134, 239, 172, ${((1 - rp) * 0.85).toFixed(3)})`;
          ctx.lineWidth = 3.6 - ring * 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, r * rp, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // 2. 2.5D double-helix golden & emerald healing energy ribbons spiraling upward
        for (let strand = 0; strand < 2; strand++) {
          const phaseOffset = strand * Math.PI;
          ctx.strokeStyle = strand === 0
            ? `rgba(254, 240, 138, ${(0.82 * fade).toFixed(3)})`
            : `rgba(134, 239, 172, ${(0.76 * fade).toFixed(3)})`;
          ctx.lineWidth = 3.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let step = 0; step <= 26; step++) {
            const sp = step / 26;
            const ang = phaseOffset + sp * Math.PI * 3.0 + progress * 5.2;
            const hx = Math.cos(ang) * (r * 0.42 * (0.45 + 0.55 * progress));
            const hy = Math.sin(ang) * (r * 0.42 * tilt * (0.45 + 0.55 * progress)) - sp * (64 + progress * 22);
            if (step === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.stroke();
        }

        // 3. 16 glowing '+' vitality motes floating upward
        for (let sp = 0; sp < 16; sp++) {
          const sa = (sp / 16) * Math.PI * 2 + progress * 1.6;
          const sr = r * (0.14 + ((sp * 0.23) % 0.72)) * (0.48 + progress * 0.52);
          const sx = Math.cos(sa) * sr;
          const sy = Math.sin(sa) * sr * tilt - progress * (34 + (sp % 4) * 14);
          const sz = sp % 3 === 0 ? 4.8 : 3.5;
          ctx.strokeStyle = sp % 2 === 0
            ? `rgba(254, 240, 138, ${(0.95 * fade).toFixed(3)})`
            : `rgba(187, 247, 208, ${(0.9 * fade).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(sx - sz, sy);
          ctx.lineTo(sx + sz, sy);
          ctx.moveTo(sx, sy - sz);
          ctx.lineTo(sx, sy + sz);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'transmutation_blast') {
        // Bron Transmutation Nova: Fracturing tilted alchemy sigil flash dissolving into 22 three-tier billowing clouds, bubbles, runes & wisps (no flat range circle!)
        const cx = fx.position.x;
        const cy = fx.position.y;
        const r = fx.radius;
        const fade = progress > 0.6 ? Math.max(0, 1 - (progress - 0.6) / 0.4) : 1;
        const bloom = Math.min(1, progress / 0.22);
        const tilt = 0.62;

        ctx.save();
        ctx.translate(cx, cy);

        // 1. Brief fracturing perspective-tilted (0.62) golden-emerald alchemy sigil flash (0..0.24s)
        if (progress < 0.26) {
          const sf = 1 - progress / 0.26;
          const sigR = r * (0.35 + 0.55 * (progress / 0.26));
          ctx.save();
          ctx.scale(1, tilt);
          ctx.rotate(progress * 4.5);
          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.92 * sf).toFixed(3)})`;
          ctx.lineWidth = 3.2;
          // Fractured glowing arcs (not a solid persistent circle)
          for (let seg = 0; seg < 6; seg++) {
            const sa = (seg / 6) * Math.PI * 2 + progress * 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, sigR, sa, sa + 0.68);
            ctx.stroke();
          }
          // Hexagram lines shattering outward
          ctx.strokeStyle = `rgba(134, 239, 172, ${(0.88 * sf).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          for (let tri = 0; tri < 2; tri++) {
            ctx.beginPath();
            for (let v = 0; v < 3; v++) {
              const va = tri * Math.PI + (v * Math.PI * 2) / 3;
              const vr = sigR * (0.86 + progress * 0.45);
              if (v === 0) ctx.moveTo(Math.cos(va) * vr, Math.sin(va) * vr);
              else ctx.lineTo(Math.cos(va) * vr, Math.sin(va) * vr);
            }
            ctx.closePath();
            ctx.stroke();
          }
          ctx.restore();
        }

        // Soft central alchemical detonation flash
        if (progress < 0.36) {
          const ff = 1 - progress / 0.36;
          const flashG = ctx.createRadialGradient(0, -10, 4, 0, -10, r * (0.4 + 0.55 * bloom));
          flashG.addColorStop(0, `rgba(255, 255, 232, ${(0.95 * ff).toFixed(3)})`);
          flashG.addColorStop(0.36, `rgba(254, 240, 138, ${(0.75 * ff).toFixed(3)})`);
          flashG.addColorStop(0.68, `rgba(74, 222, 128, ${(0.42 * ff).toFixed(3)})`);
          flashG.addColorStop(1, 'rgba(34, 197, 94, 0)');
          ctx.fillStyle = flashG;
          ctx.beginPath();
          ctx.arc(0, -10, r * (0.4 + 0.55 * bloom), 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. 22 three-tier billowing emerald / chartreuse / gold radial-gradient smoke clouds
        const cloudCount = 22;
        for (let i = 0; i < cloudCount; i++) {
          const tier = i % 3;
          const ang = (i / cloudCount) * Math.PI * 2 + Math.sin(i * 3.1) * 0.28 + progress * (tier === 0 ? 0.2 : -0.15);
          const drift = (0.12 + tier * 0.2) * r * (0.3 + progress * 0.96);
          const px = Math.cos(ang) * drift;
          const py = Math.sin(ang) * drift * tilt - progress * (28 + tier * 16 + (i % 4) * 10);
          const pr = (16 + tier * 8 + (i % 2) * 5) * (0.62 + progress * 0.88) * (1 - progress * 0.24);
          const pg = ctx.createRadialGradient(px - pr * 0.22, py - pr * 0.26, pr * 0.1, px, py, pr);
          if (tier === 0) {
            pg.addColorStop(0, `rgba(254, 249, 195, ${(0.74 * fade).toFixed(3)})`);
            pg.addColorStop(0.52, `rgba(234, 179, 8, ${(0.42 * fade).toFixed(3)})`);
            pg.addColorStop(1, 'rgba(161, 98, 7, 0)');
          } else if (tier === 1) {
            pg.addColorStop(0, `rgba(217, 249, 157, ${(0.7 * fade).toFixed(3)})`);
            pg.addColorStop(0.55, `rgba(101, 163, 13, ${(0.42 * fade).toFixed(3)})`);
            pg.addColorStop(1, 'rgba(54, 83, 20, 0)');
          } else {
            pg.addColorStop(0, `rgba(134, 239, 172, ${(0.66 * fade).toFixed(3)})`);
            pg.addColorStop(0.55, `rgba(21, 128, 61, ${(0.4 * fade).toFixed(3)})`);
            pg.addColorStop(1, 'rgba(5, 46, 22, 0)');
          }
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. 10 spiraling upward emerald-gold wisps
        for (let w = 0; w < 10; w++) {
          const wa = (w / 10) * Math.PI * 2 + progress * 2.8;
          const wr = r * (0.14 + (w % 4) * 0.14) * (0.5 + progress * 0.7);
          const wx = Math.cos(wa) * wr;
          const wy = Math.sin(wa) * wr * tilt - progress * (44 + (w % 3) * 20);
          ctx.strokeStyle = w % 2 === 0
            ? `rgba(254, 240, 138, ${(0.68 * fade).toFixed(3)})`
            : `rgba(134, 239, 172, ${(0.68 * fade).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(wx, wy + 12);
          ctx.quadraticCurveTo(wx + Math.sin(wa) * 12, wy, wx - Math.cos(wa) * 8, wy - 14);
          ctx.stroke();
        }

        // 4. 12 popping glossy cauldron bubbles across the tilted ground plane
        for (let b = 0; b < 12; b++) {
          const ba = b * 0.74 + 0.35;
          const bd = (0.18 + (b % 4) * 0.19) * r * bloom;
          const bx = Math.cos(ba) * bd;
          const by = Math.sin(ba) * bd * tilt;
          const life = (progress * 1.55 + b * 0.14) % 1;
          const br = (4 + (b % 3) * 2.6) * Math.sin(life * Math.PI);
          if (br > 0.6) {
            ctx.fillStyle = b % 2 === 0 ? `rgba(217, 249, 157, ${(0.88 * fade).toFixed(3)})` : `rgba(134, 239, 172, ${(0.86 * fade).toFixed(3)})`;
            ctx.strokeStyle = `rgba(20, 83, 45, ${(0.76 * fade).toFixed(3)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(bx, by - life * 16, br, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.88 * fade).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx - br * 0.3, by - life * 16 - br * 0.3, Math.max(0.7, br * 0.28), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 5. 16 spinning 4-point alchemy star runes (✦)
        for (let s = 0; s < 16; s++) {
          const sa = (s / 16) * Math.PI * 2 + progress * 2.1;
          const sd = r * (0.14 + ((s * 37) % 68) / 100) * (0.38 + progress * 0.72);
          const sx = Math.cos(sa) * sd;
          const sy = Math.sin(sa) * sd * 0.48 - progress * (48 + (s % 4) * 20);
          const sr = (5.0 + (s % 3) * 2.4) * (1 - progress * 0.42);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(progress * (s % 2 === 0 ? 5.5 : -4.8) + s);
          ctx.fillStyle = s % 2 === 0 ? `rgba(254, 240, 138, ${(0.96 * fade).toFixed(3)})` : `rgba(134, 239, 172, ${(0.92 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -sr);
          ctx.lineTo(sr * 0.3, -sr * 0.3);
          ctx.lineTo(sr, 0);
          ctx.lineTo(sr * 0.3, sr * 0.3);
          ctx.lineTo(0, sr);
          ctx.lineTo(-sr * 0.3, sr * 0.3);
          ctx.lineTo(-sr, 0);
          ctx.lineTo(-sr * 0.3, -sr * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      } else if (fx.kind === 'frog_transform') {
        // Individual enemy frog polymorph poof: golden-white flash, 10 radial emerald-gold clouds, 6 twinkling stars & tiny glyph puff!
        const cx = fx.position.x;
        const cy = fx.position.y;
        const fade = 1 - progress;
        ctx.save();
        ctx.translate(cx, cy - 10);

        // Soft golden-white pop flash
        if (progress < 0.36) {
          const ff = 1 - progress / 0.36;
          const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
          fg.addColorStop(0, `rgba(255, 255, 240, ${(0.95 * ff).toFixed(3)})`);
          fg.addColorStop(0.5, `rgba(254, 240, 138, ${(0.62 * ff).toFixed(3)})`);
          fg.addColorStop(0.78, `rgba(74, 222, 128, ${(0.38 * ff).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(34, 197, 94, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.fill();
        }

        // 10 soft radial-gradient emerald-gold poof clouds
        for (let c = 0; c < 10; c++) {
          const ca = (c / 10) * Math.PI * 2 + progress * 3.6;
          const cd = 4 + progress * (20 + (c % 3) * 6);
          const px = Math.cos(ca) * cd;
          const py = Math.sin(ca) * cd * 0.62 - progress * (12 + (c % 2) * 8);
          const pr = (9 + (c % 3) * 3.2) * (1 - progress * 0.38);
          const cg = ctx.createRadialGradient(px, py, 1, px, py, pr);
          if (c % 2 === 0) {
            cg.addColorStop(0, `rgba(217, 249, 157, ${(0.84 * fade).toFixed(3)})`);
            cg.addColorStop(0.58, `rgba(74, 222, 128, ${(0.5 * fade).toFixed(3)})`);
            cg.addColorStop(1, 'rgba(21, 128, 61, 0)');
          } else {
            cg.addColorStop(0, `rgba(254, 249, 195, ${(0.82 * fade).toFixed(3)})`);
            cg.addColorStop(0.58, `rgba(250, 204, 21, ${(0.45 * fade).toFixed(3)})`);
            cg.addColorStop(1, 'rgba(161, 98, 7, 0)');
          }
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tiny rising golden diamond glyph puff above the frog
        ctx.save();
        ctx.translate(0, -14 - progress * 24);
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.92 * fade).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(4, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // 6 twinkling transmutation stars
        for (let s = 0; s < 6; s++) {
          const sa = (s / 6) * Math.PI * 2 + progress * 5.0;
          const sx = Math.cos(sa) * (9 + progress * 20);
          const sy = Math.sin(sa) * 9 - progress * (16 + s * 5);
          const sr = (3.8 + (s % 2) * 1.4) * fade * (0.75 + 0.25 * Math.sin(progress * 18 + s));
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(progress * 4.5 + s);
          ctx.fillStyle = s % 2 === 0 ? `rgba(254, 240, 138, ${fade.toFixed(3)})` : `rgba(134, 239, 172, ${fade.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, -sr);
          ctx.lineTo(sr * 0.32, -sr * 0.32);
          ctx.lineTo(sr, 0);
          ctx.lineTo(sr * 0.32, sr * 0.32);
          ctx.lineTo(0, sr);
          ctx.lineTo(-sr * 0.32, sr * 0.32);
          ctx.lineTo(-sr, 0);
          ctx.lineTo(-sr * 0.32, -sr * 0.32);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'dark_magic_orb') {
        // Mahad Dark Magic: Pitch-black orb thrown (~0.38s) -> dark explosion & ~3s lush billowing black smoke!
        const start = fx.position;
        const end = fx.endPosition ?? fx.position;
        const flightEnd = Math.min(0.45, 0.38 / Math.max(0.5, fx.duration));

        if (progress < flightEnd) {
          const ft = progress / flightEnd;
          const ox = start.x + (end.x - start.x) * ft;
          const oy = start.y + (end.y - start.y) * ft - Math.sin(ft * Math.PI) * 42;

          // Rich layered curling dark smoke trail behind the orb
          for (let w = 10; w >= 1; w--) {
            const pft = Math.max(0, ft - w * 0.042);
            const driftX = Math.sin(ft * 14 + w * 1.1) * (1.2 + w * 0.65);
            const driftY = -w * 1.8 - Math.cos(ft * 11 + w * 0.9) * 1.4;
            const wx = start.x + (end.x - start.x) * pft + driftX;
            const wy = start.y + (end.y - start.y) * pft - Math.sin(pft * Math.PI) * 42 + driftY;
            const wr = 7 + w * 1.45;
            const wAlpha = (1 - w / 12) * 0.62;
            const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, wr);
            wg.addColorStop(0, `rgba(9, 9, 11, ${wAlpha})`);
            wg.addColorStop(0.5, `rgba(39, 39, 42, ${wAlpha * 0.72})`);
            wg.addColorStop(1, 'rgba(24, 24, 27, 0)');
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(wx, wy, wr, 0, Math.PI * 2);
            ctx.fill();
          }

          // Pitch-Black Shadow Orb with soft outer aura & crisp dark-ink core
          ctx.save();
          ctx.translate(ox, oy);
          const auraG = ctx.createRadialGradient(0, 0, 4, 0, 0, 18);
          auraG.addColorStop(0, 'rgba(9, 9, 11, 0.78)');
          auraG.addColorStop(0.6, 'rgba(39, 39, 42, 0.36)');
          auraG.addColorStop(1, 'rgba(9, 9, 11, 0)');
          ctx.fillStyle = auraG;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();

          const orbG = ctx.createRadialGradient(-2, -2, 1.5, 0, 0, 10.5);
          orbG.addColorStop(0, '#52525b');
          orbG.addColorStop(0.42, '#18181b');
          orbG.addColorStop(1, '#09090b');
          ctx.fillStyle = orbG;
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // Dark Explosion & Lush Layered Billowing Black Smoke Column
          const st = (progress - flightEnd) / (1 - flightEnd);
          const fade = st > 0.68 ? Math.max(0, 1 - (st - 0.68) / 0.32) : 1;
          const expand = Math.pow(st, 0.68);
          const blastR = fx.radius * (0.28 + Math.min(1, st * 4.2) * 0.72);

          ctx.save();
          ctx.translate(end.x, end.y);

          // Initial dark void shockwave ellipse (perspective-tilted)
          if (st < 0.24) {
            const bf = 1 - st / 0.24;
            const blastG = ctx.createRadialGradient(0, 0, 4, 0, 0, blastR);
            blastG.addColorStop(0, `rgba(9, 9, 11, ${0.9 * bf})`);
            blastG.addColorStop(0.55, `rgba(24, 24, 27, ${0.68 * bf})`);
            blastG.addColorStop(1, 'rgba(9, 9, 11, 0)');
            ctx.fillStyle = blastG;
            ctx.beginPath();
            ctx.ellipse(0, 0, blastR, blastR * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(82, 82, 91, ${0.85 * bf})`;
            ctx.lineWidth = 3.0;
            ctx.beginPath();
            ctx.ellipse(0, 0, blastR, blastR * 0.62, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Lingering low-lying dark smoke blanket across the ground (perspective-tilted ellipses)
          const blanketR = fx.radius * (0.62 + expand * 0.42);
          for (let gb = 0; gb < 3; gb++) {
            const gAng = gb * 2.1 + st * 0.55;
            const gx = Math.cos(gAng) * fx.radius * 0.16 * expand;
            const gy = Math.sin(gAng) * fx.radius * 0.08 * expand;
            const gr = blanketR * (0.86 - gb * 0.12);
            const groundG = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
            groundG.addColorStop(0, `rgba(9, 9, 11, ${0.56 * fade})`);
            groundG.addColorStop(0.58, `rgba(24, 24, 27, ${0.38 * fade})`);
            groundG.addColorStop(1, 'rgba(9, 9, 11, 0)');
            ctx.save();
            ctx.translate(gx, gy);
            ctx.scale(1, 0.62);
            ctx.fillStyle = groundG;
            ctx.beginPath();
            ctx.arc(0, 0, gr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 30 multi-layered soft billowing plumes curling upward (dense base -> mid curls -> tall wisps)
          for (let sm = 0; sm < 30; sm++) {
            const layer = sm < 10 ? 0 : sm < 22 ? 1 : 2;
            const ang = sm * 2.39996 + st * (layer === 2 ? 1.65 : 1.05);
            const maxSpread = layer === 0 ? 0.78 : layer === 1 ? 0.64 : 0.46;
            const spread =
              fx.radius * (0.08 + ((sm * 0.173) % maxSpread)) * (0.42 + expand * 0.85);
            const sway = Math.sin(st * (5.5 + layer * 1.8) + sm * 1.3) * (6 + layer * 4);
            const sx = Math.cos(ang) * spread + sway;
            const riseHeight =
              layer === 0
                ? 22 + (sm % 4) * 10
                : layer === 1
                  ? 54 + (sm % 5) * 14
                  : 92 + (sm % 4) * 18;
            const rise = Math.pow(st, 0.78 + layer * 0.08) * riseHeight;
            const sy = Math.sin(ang) * spread * 0.42 - rise;
            const baseSize = layer === 0 ? 22 : layer === 1 ? 18 : 14;
            const sRad = (baseSize + (sm % 4) * 5.2) * (0.68 + Math.pow(st, 0.58) * 1.08);
            const sAlpha =
              fade * (layer === 0 ? 0.72 : layer === 1 ? 0.66 : 0.52) * (0.85 + (sm % 3) * 0.07);

            const sg = ctx.createRadialGradient(-sRad * 0.16 + sx, -sRad * 0.18 + sy, sRad * 0.12, sx, sy, sRad);
            if (layer === 0) {
              sg.addColorStop(0, `rgba(9, 9, 11, ${sAlpha})`);
              sg.addColorStop(0.56, `rgba(24, 24, 27, ${sAlpha * 0.78})`);
              sg.addColorStop(1, 'rgba(24, 24, 27, 0)');
            } else if (layer === 1) {
              sg.addColorStop(0, `rgba(18, 18, 22, ${sAlpha})`);
              sg.addColorStop(0.52, `rgba(39, 39, 42, ${sAlpha * 0.74})`);
              sg.addColorStop(1, 'rgba(39, 39, 42, 0)');
            } else {
              sg.addColorStop(0, `rgba(39, 39, 42, ${sAlpha})`);
              sg.addColorStop(0.55, `rgba(82, 82, 91, ${sAlpha * 0.56})`);
              sg.addColorStop(1, 'rgba(63, 63, 70, 0)');
            }
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(sx, sy, sRad, 0, Math.PI * 2);
            ctx.fill();
          }

          // 12 curling ash & ember specks spiraling inside the smoke column
          for (let em = 0; em < 12; em++) {
            const eAng = em * 1.9 + st * 4.2;
            const eSpread = fx.radius * (0.14 + (em % 4) * 0.14) * (0.4 + expand * 0.75);
            const ex = Math.cos(eAng) * eSpread;
            const ey =
              Math.sin(eAng) * eSpread * 0.35 - Math.pow(st, 0.72) * (46 + (em % 5) * 22);
            const eAlpha = fade * (0.55 + Math.sin(st * 16 + em) * 0.3);
            ctx.fillStyle =
              em % 3 === 0
                ? `rgba(161, 161, 170, ${eAlpha})`
                : `rgba(113, 113, 122, ${eAlpha})`;
            ctx.beginPath();
            ctx.arc(ex, ey, 1.6 + (em % 2) * 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (fx.kind === 'great_arrow') {
        // Sylvia Piercing Shot: Giant High-Velocity Emerald-Gold Great Arrow + Sonic Wind Cones + Pierced Sparks!
        const start = fx.position;
        const end = fx.endPosition ?? fx.position;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const totalDist = Math.hypot(dx, dy) || 1;
        const ang = Math.atan2(dy, dx);
        // Arrow zips cleanly across full path in 0..0.58, then wind wake & pierce bursts fade cleanly
        const flyP = Math.min(1, progress / 0.58);
        const easeFly = 1 - Math.pow(1 - flyP, 2.2);
        const arrowX = start.x + dx * easeFly;
        const arrowY = start.y + dy * easeFly;
        const wakeAlpha = progress < 0.58 ? 0.92 : Math.max(0, 1 - (progress - 0.58) / 0.42);

        // 1. Sinuous emerald-gold wind slipstream wake behind the giant arrow
        ctx.save();
        ctx.translate(start.x, start.y);
        ctx.rotate(ang);
        const curLen = totalDist * easeFly;
        const wakeTail = Math.max(0, curLen - 165);
        if (curLen > 8) {
          const wGrad = ctx.createLinearGradient(wakeTail, 0, curLen, 0);
          wGrad.addColorStop(0, 'rgba(74, 222, 128, 0)');
          wGrad.addColorStop(0.55, `rgba(74, 222, 128, ${wakeAlpha * 0.52})`);
          wGrad.addColorStop(1, `rgba(254, 240, 138, ${wakeAlpha * 0.85})`);
          ctx.strokeStyle = wGrad;
          ctx.lineWidth = 7 * wakeAlpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(wakeTail, 0);
          ctx.lineTo(curLen, 0);
          ctx.stroke();

          // Twin spiral wind ribbons curling around the arrow's slipstream
          for (const side of [-1, 1]) {
            ctx.strokeStyle = `rgba(187, 247, 208, ${wakeAlpha * 0.65})`;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            for (let s = 0; s <= 12; s++) {
              const frac = s / 12;
              const rx = wakeTail + (curLen - wakeTail) * frac;
              const ry = Math.sin(frac * 9 - progress * 24 + side * Math.PI) * 9 * (1 - frac * 0.3);
              if (s === 0) ctx.moveTo(rx, ry);
              else ctx.lineTo(rx, ry);
            }
            ctx.stroke();
          }
        }
        ctx.restore();

        // 2. Pierced-Enemy Impact Bursts triggered at the exact moment the Great Arrow passes each hit target!
        if (fx.points && fx.points.length > 0) {
          for (const hp of fx.points) {
            const dAlong = Math.hypot(hp.x - start.x, hp.y - start.y);
            const hitT = (dAlong / totalDist) * 0.58;
            if (progress < hitT) continue;
            const localP = Math.min(1, (progress - hitT) / 0.35);
            const bAlpha = Math.max(0, 1 - localP);
            ctx.save();
            ctx.translate(hp.x, hp.y);
            ctx.strokeStyle = `rgba(254, 240, 138, ${bAlpha})`;
            ctx.lineWidth = 3.0 * (1 - localP * 0.5);
            ctx.beginPath();
            ctx.arc(0, 0, 10 + localP * 26, 0, Math.PI * 2);
            ctx.stroke();
            for (let sp = 0; sp < 6; sp++) {
              const sa = ang + (sp - 2.5) * 0.32;
              ctx.strokeStyle = `rgba(134, 239, 172, ${bAlpha})`;
              ctx.lineWidth = 2.0;
              ctx.beginPath();
              ctx.moveTo(Math.cos(sa) * 6, Math.sin(sa) * 6);
              ctx.lineTo(Math.cos(sa) * (12 + localP * 24), Math.sin(sa) * (12 + localP * 24));
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // 3. The Giant Great Arrow Body + Sonic Wind Cones (visible during flight & brief exit fade)
        const arrowAlpha = progress < 0.58 ? 1 : Math.max(0, 1 - (progress - 0.58) / 0.16);
        if (arrowAlpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = arrowAlpha;
          ctx.translate(arrowX, arrowY);
          ctx.rotate(ang);

          // Sonic Mach shock-cone framing the giant arrowhead
          ctx.strokeStyle = 'rgba(220, 252, 231, 0.88)';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(4, -14);
          ctx.quadraticCurveTo(22, -4, 30, 0);
          ctx.quadraticCurveTo(22, 4, 4, 14);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-12, -11);
          ctx.quadraticCurveTo(4, -3, 14, 0);
          ctx.quadraticCurveTo(4, 3, -12, 11);
          ctx.stroke();

          // Emerald aura glow around giant arrowhead
          const tipGlow = ctx.createRadialGradient(14, 0, 2, 14, 0, 22);
          tipGlow.addColorStop(0, 'rgba(254, 249, 195, 0.85)');
          tipGlow.addColorStop(0.5, 'rgba(74, 222, 128, 0.45)');
          tipGlow.addColorStop(1, 'rgba(74, 222, 128, 0)');
          ctx.fillStyle = tipGlow;
          ctx.beginPath();
          ctx.arc(14, 0, 22, 0, Math.PI * 2);
          ctx.fill();

          // Thick dark-inked golden-oak Great Shaft (~46px total arrow length!)
          ctx.strokeStyle = '#052e16';
          ctx.lineWidth = 6.2;
          ctx.beginPath();
          ctx.moveTo(-26, 0);
          ctx.lineTo(10, 0);
          ctx.stroke();
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 3.0;
          ctx.stroke();

          // Swept emerald-white twin fletching wings at tail
          ctx.fillStyle = '#22c55e';
          ctx.strokeStyle = '#052e16';
          ctx.lineWidth = 1.6;
          for (const dir of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(-26, 0);
            ctx.lineTo(-35, dir * 8.5);
            ctx.lineTo(-19, dir * 4.5);
            ctx.lineTo(-14, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }

          // Gilded collar ring + massive razor-sharp emerald-steel broadhead!
          ctx.fillStyle = '#facc15';
          ctx.fillRect(6, -3.5, 4, 7);

          const headGrad = ctx.createLinearGradient(8, -8, 28, 8);
          headGrad.addColorStop(0, '#bbf7d0');
          headGrad.addColorStop(0.5, '#f8fafc');
          headGrad.addColorStop(1, '#4ade80');
          ctx.fillStyle = headGrad;
          ctx.strokeStyle = '#052e16';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(28, 0);
          ctx.lineTo(7, -8.5);
          ctx.lineTo(11, 0);
          ctx.lineTo(7, 8.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (fx.kind === 'void_portal') {
        // Abyssal Archmage Swirling Void Summoning Rift on the road!
        const openScale = progress < 0.2 ? progress / 0.2 : progress > 0.8 ? (1 - progress) / 0.2 : 1;
        const r = fx.radius * openScale;
        ctx.translate(fx.position.x, fx.position.y);
        ctx.scale(1, 0.55);
        ctx.rotate(state.elapsedTime * 5);

        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(4, r));
        grad.addColorStop(0, '#090414');
        grad.addColorStop(0.55, '#7e22ce');
        grad.addColorStop(0.84, '#e879f9');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(4, r), 0, Math.PI * 2);
        ctx.fill();

        // Spinning glowing arcane hexagram rune ring inside the rift!
        if (r > 18) {
          ctx.strokeStyle = '#f0abfc';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
          ctx.stroke();
          for (let tri = 0; tri < 2; tri++) {
            ctx.beginPath();
            for (let k = 0; k < 3; k++) {
              const ang = (k * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
              const px = Math.cos(ang) * r * 0.78;
              const py = Math.sin(ang) * r * 0.78;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.strokeStyle = tri === 0 ? '#7dd3fc' : '#f5d0fe';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      } else if (fx.kind === 'dimension_rift') {
        // Mahad Dimension Obliterate: Full-radius black dark-magic particle tornado for skill duration
        const cx = fx.position.x;
        const cy = fx.position.y;
        const r = fx.radius * 0.56;
        const fadeIn = progress < 0.12 ? progress / 0.12 : 1;
        const fadeOut = progress > 0.8 ? Math.max(0, (1 - progress) / 0.2) : 1;
        const alpha = fadeIn * fadeOut;
        const spin = state.elapsedTime * 5.6;
        const tornadoH = Math.min(240, Math.max(115, fx.radius * 0.92)) * 0.56;

        ctx.save();

        // 1. Swirling dark-magic vortex ribbon strands rising from base to full radius
        const strandCount = 5;
        for (let s = 0; s < strandCount; s++) {
          const baseAng = spin * 0.85 + (s / strandCount) * Math.PI * 2;
          const steps = 18;
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const hFrac = i / steps;
            const ang = baseAng + hFrac * Math.PI * 2.4;
            const funnelR = r * (0.28 + 0.72 * Math.pow(hFrac, 0.72));
            const px = cx + Math.cos(ang) * funnelR;
            const py = cy - hFrac * tornadoH + Math.sin(ang) * funnelR * 0.44;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `rgba(107, 114, 128, ${0.72 * alpha})`;
          ctx.lineWidth = Math.max(10.5, fx.radius * 0.075 * 1.5);
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.strokeStyle = `rgba(209, 213, 219, ${0.42 * alpha})`;
          ctx.lineWidth = Math.max(2.2, r * 0.022);
          ctx.stroke();
        }

        // 3. Dense orbiting gray dark-magic particles filling the tornado
        const particleCount = fx.radius > 220 ? 96 : 68;
        for (let p = 0; p < particleCount; p++) {
          // Deterministic per-particle parameters
          const seed1 = ((p * 73) % 97) / 97;
          const seed2 = ((p * 41) % 89) / 89;
          const seed3 = ((p * 19) % 53) / 53;

          // Continuous upward spiral cycle [0..1)
          const cycle = (progress * (1.5 + seed2 * 1.1) + seed1) % 1;
          // Keep ~30% of particles sweeping near the ground outer rim so radius is unmistakable
          const isRimSweeper = p % 3 === 0;
          const hFrac = isRimSweeper ? cycle * 0.28 : cycle;
          const funnelFactor = isRimSweeper
            ? 0.72 + 0.28 * seed3
            : 0.22 + 0.78 * Math.pow(hFrac, 0.68) * (0.65 + 0.35 * seed3);
          const orbitR = r * funnelFactor;

          const angSpeed = (1.15 - funnelFactor * 0.35) * (p % 2 === 0 ? 1 : 0.88);
          const ang = spin * angSpeed + seed1 * Math.PI * 2 + cycle * Math.PI * 3.4;

          const px = cx + Math.cos(ang) * orbitR;
          const py = cy - hFrac * tornadoH + Math.sin(ang) * orbitR * 0.48;

          // Tangential velocity direction for motion streak
          const tx = -Math.sin(ang);
          const ty = Math.cos(ang) * 0.48;
          const streakLen = (9 + seed2 * 13) * Math.min(1.4, r / 140);
          const pSize = (3.2 + seed3 * 4.8) * Math.min(1.35, 0.85 + r / 360);
          const pAlpha = Math.sin(cycle * Math.PI) * 0.92 * alpha;

          // Gray smoke / ash trail streak (50% thicker lines)
          ctx.strokeStyle =
            p % 7 === 0
              ? `rgba(156, 163, 175, ${pAlpha * 0.75})`
              : `rgba(75, 85, 99, ${pAlpha * 0.85})`;
          ctx.lineWidth = pSize * 1.15 * 1.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px - tx * streakLen, py - ty * streakLen);
          ctx.lineTo(px, py);
          ctx.stroke();

          // Core gray particle body
          ctx.fillStyle =
            p % 9 === 0
              ? `rgba(229, 231, 235, ${pAlpha * 0.85})`
              : p % 5 === 0
                ? `rgba(156, 163, 175, ${pAlpha * 0.92})`
                : `rgba(82, 82, 91, ${pAlpha * 0.95})`;
          ctx.beginPath();
          ctx.arc(px, py, pSize * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      } else if (fx.kind === 'blade_dance') {
        // High-speed 3D Spinning Blade Tornado Cyclone!
        const ease = 1 - Math.pow(1 - progress, 2);
        const r = fx.radius * (0.38 + 0.62 * ease);
        const cx = fx.position.x;
        const cy = fx.position.y;
        const spin = state.elapsedTime * 28 + progress * 12;

        ctx.save();
        ctx.translate(cx, cy);
        for (let tier = 0; tier < 3; tier++) {
          const tierR = r * (0.48 + tier * 0.26);
          const tierY = -tier * 18;
          ctx.save();
          ctx.translate(0, tierY);
          ctx.scale(1, 0.52);
          ctx.rotate(spin * (tier % 2 === 0 ? 1 : -1.2) + tier * 1.5);
          ctx.strokeStyle = tier % 2 === 0 ? '#facc15' : '#f87171';
          ctx.lineWidth = 4.6 - tier * 0.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, tierR, 0, Math.PI * 1.25);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, tierR * 0.88, Math.PI * 0.75, Math.PI * 1.7);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'taunt_wave') {
        // Baldur Unyielding Shout: 8 outward-flying golden-sapphire war-crest arrowheads (no rings/outlines)
        const cx = fx.position.x;
        const cy = fx.position.y;
        const fade = Math.max(0, 1 - progress * 0.92);
        const crestR = fx.radius * (0.2 + 0.82 * (1 - Math.pow(1 - progress, 2.0)));
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.2;
          const px = cx + Math.cos(ang) * crestR;
          const py = cy + Math.sin(ang) * crestR * 0.58;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.globalAlpha = fade;
          ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#60a5fa';
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-4, -4.5);
          ctx.lineTo(-1.5, 0);
          ctx.lineTo(-4, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (fx.kind === 'stun_burst') {
        const cx = fx.position.x;
        const cy = fx.position.y;
        const ease = 1 - Math.pow(1 - progress, 2.2);
        const rx = fx.radius * (0.24 + 0.76 * ease);
        const ry = rx * 0.58;
        const fade = Math.max(0, 1 - progress);
        // 6 rune shards spinning along rim (no outer ring/outline)
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + progress * 1.4;
          const sx = cx + Math.cos(ang) * rx * 0.92;
          const sy = cy + Math.sin(ang) * ry * 0.92 - Math.sin(progress * Math.PI) * 8;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + progress * 3);
          ctx.globalAlpha = fade;
          ctx.fillStyle = fx.color;
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(4, 0);
          ctx.lineTo(0, 5);
          ctx.lineTo(-4, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (fx.kind === 'ignis_aoe_burst') {
        // Ignis Basic Attack AoE (50px): compact 2.5D swirling arcane-emerald whirlwind at waist height
        const cx = fx.position.x;
        const cy = fx.position.y - 18;
        const ease = 1 - Math.pow(1 - progress, 2.2);
        const rx = fx.radius * (0.38 + 0.58 * ease);
        const fade = progress > 0.65 ? Math.max(0, (1 - progress) / 0.35) : 1;
        const spin = progress * Math.PI * 3.8;

        ctx.save();
        ctx.globalAlpha = fade;

        // Soft arcane-violet & emerald mist at waist height
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        g.addColorStop(0, 'rgba(192, 132, 252, 0.34)');
        g.addColorStop(0.65, 'rgba(74, 222, 128, 0.18)');
        g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, rx * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3 stacked 2.5D swirling vortex ribbons ascending through waist height
        for (let l = 0; l < 3; l++) {
          const ly = cy + 8 - l * 9 - progress * 4;
          const lr = rx * (0.58 + l * 0.18);
          const a0 = spin * (l % 2 === 0 ? 1 : -0.85) + l * 2.1;
          const a1 = a0 + Math.PI * 1.28;
          ctx.save();
          ctx.translate(cx, ly);
          ctx.scale(1, 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, lr, a0, a1);
          ctx.strokeStyle = 'rgba(20, 17, 26, 0.72)';
          ctx.lineWidth = (4.6 - l * 0.6) * (1 - progress * 0.3);
          ctx.stroke();
          ctx.strokeStyle = l % 2 === 0 ? '#c084fc' : '#4ade80';
          ctx.lineWidth = (2.4 - l * 0.3) * (1 - progress * 0.3);
          ctx.stroke();
          ctx.restore();
        }

        // 6 small inked arcane/emerald shards orbiting inside the whirlwind
        for (let i = 0; i < 6; i++) {
          const ang = spin * 1.15 + (i / 6) * Math.PI * 2;
          const distR = rx * (0.52 + (i % 2) * 0.3);
          const sx = cx + Math.cos(ang) * distR;
          const sy = cy + 6 - (i % 3) * 7 + Math.sin(ang) * distR * 0.48;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + Math.PI * 0.5);
          ctx.fillStyle = i % 2 === 0 ? '#c084fc' : '#4ade80';
          ctx.beginPath();
          ctx.moveTo(4.5, 0);
          ctx.lineTo(0, -2.2);
          ctx.lineTo(-3.5, 0);
          ctx.lineTo(0, 2.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else {
        const r = fx.radius * (0.35 + 0.65 * progress);
        ctx.beginPath();
        ctx.ellipse(fx.position.x, fx.position.y, r, r * 0.62, 0, 0, Math.PI * 2);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawParticles(state: GameState): void {
    const ctx = this.ctx;
    for (const pt of state.particles) {
      const ratio = 1 - pt.elapsed / pt.duration;
      if (ratio <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ratio);
      const s = pt.size * (0.4 + 0.6 * ratio);
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1;
      ctx.fillRect(pt.position.x - s / 2, pt.position.y - s / 2, s, s);
      ctx.strokeRect(pt.position.x - s / 2, pt.position.y - s / 2, s, s);
      ctx.restore();
    }
  }

  private drawFloatingTexts(state: GameState): void {
    const ctx = this.ctx;
    for (const ft of state.floatingTexts) {
      const t = ft.elapsed / ft.duration;
      const alpha = Math.max(0, 1 - Math.pow(t, 1.5));
      const baseSize = ft.fontSize ?? 12;
      const pop = ft.scalePop && t < 0.2 ? 1 + (1 - t / 0.2) * 0.35 : 1;
      const finalSize = Math.round(baseSize * pop);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${finalSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.94)';
      ctx.lineWidth = finalSize >= 15 ? 4.5 : 3.2;
      ctx.strokeText(ft.text, ft.position.x, ft.position.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.position.x, ft.position.y);
      ctx.restore();
    }
  }

  private drawBossSpawnVignette(state: GameState): void {
    if (state.bossAlertTimer <= 0) return;

    const ctx = this.ctx;
    const { width, height } = state.map;
    const t = state.bossAlertTimer / 2.6; // 1 -> 0
    const fade = t > 0.82 ? (1 - t) / 0.18 : Math.min(1, t / 0.35);
    const pulse = 0.72 + Math.sin(state.elapsedTime * 11) * 0.28;

    ctx.save();
    // Subtle dark screen dimming + pulsing crimson edge warning vignette!
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      height * 0.25,
      width * 0.5,
      height * 0.5,
      width * 0.62,
    );
    grad.addColorStop(0, `rgba(10, 4, 8, ${0.14 * fade})`);
    grad.addColorStop(0.65, `rgba(127, 29, 29, ${0.26 * fade * pulse})`);
    grad.addColorStop(1, `rgba(153, 27, 27, ${0.62 * fade * pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Dramatic centered Boss Warning Title Bar
    if (state.bossAlertName) {
      ctx.globalAlpha = fade;
      const barW = 480;
      const barH = 54;
      const bx = (width - barW) / 2;
      const by = 62;
      this.drawRoundedRect(bx, by, barW, barH, 10);
      ctx.fillStyle = 'rgba(24, 8, 12, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText('⚠️ WARNING — GIANT BOSS APPROACHING ⚠️', width / 2, by + 20);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(state.bossAlertName, width / 2, by + 44);
    }
    ctx.restore();
  }

  private drawWaveWarningBadges(state: GameState): void {
    const wave = state.wave;
    if (state.phase !== 'playing' && state.phase !== 'paused') {
      return;
    }

    const ctx = this.ctx;
    const pulse = 1 + Math.sin(state.elapsedTime * 8) * 0.06;
    const waitingForStart = !wave.battleStarted;

    for (const portal of state.map.spawnPortals) {
      const isNorth = portal.id.includes('north');
      const lane = isNorth ? wave.lanes.north : wave.lanes.south;
      if (!waitingForStart && (!lane.warningActive || !lane.preview)) continue;

      const preview = lane.preview;
      const ratio = waitingForStart
        ? 1
        : Math.max(0, Math.min(1, lane.countdown / Math.max(1, wave.warningDuration)));
      const secs = Math.ceil(Math.max(0.1, lane.countdown));
      const bx = portal.position.x + 54;
      const by = portal.position.y;

      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(pulse, pulse);

      // Outer danger halo
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = waitingForStart
        ? 'rgba(250, 204, 21, 0.34)'
        : preview?.hasBoss
          ? 'rgba(225, 29, 72, 0.32)'
          : 'rgba(234, 88, 12, 0.28)';
      ctx.fill();

      // Dark crimson medallion body
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fillStyle = waitingForStart
        ? '#991b1b'
        : preview?.hasBoss
          ? '#881337'
          : '#7c2d12';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#1c1917';
      ctx.stroke();

      // Full golden ring when waiting for manual start, or 10-second radial countdown arc
      ctx.beginPath();
      ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = waitingForStart
        ? '#fde047'
        : preview?.hasBoss
          ? '#fb7185'
          : '#facc15';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Skull / Boss icon & label
      ctx.textAlign = 'center';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(!waitingForStart && preview?.hasBoss ? '👑' : '💀', 0, -1);
      ctx.font = '900 10px system-ui, sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(waitingForStart ? 'START' : `${secs}s`, 0, 13);
      ctx.restore();

      // During active wave countdowns, only show the medallion + remaining seconds (no enemy unit intro tooltip)
      if (!waitingForStart) continue;

      // Compact battle-start prompt beside medallion before Wave 1 starts
      ctx.save();
      const boxX = bx + 28;
      const boxY = by - 14;
      const sideLabel = isNorth ? '북부' : '남부';
      const title = `💀 [${sideLabel}] 해골 클릭 시 전투 시작!`;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const maxW = ctx.measureText(title).width + 20;
      this.drawRoundedRect(boxX, boxY, Math.max(165, maxW), 28, 8);
      ctx.fillStyle = 'rgba(28, 20, 14, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(title, boxX + 10, boxY + 18);
      ctx.restore();
    }
  }

  private drawModeBanner(state: GameState): void {
    const ctx = this.ctx;
    let banner: string | null = null;
    if (state.interactionMode.type === 'set_rally') {
      banner = '🚩 집결지 설정 모드 — 사거리 안의 길목을 좌클릭하세요 (우클릭 취소)';
    } else if (state.interactionMode.type === 'cast_skill' && state.hero) {
      const sk = HERO_MAP[state.hero.configId].skills[state.interactionMode.skillSlot - 1];
      banner = `⚡ 영웅 스킬 [${sk.name}] 조준 중 — 목표 지점을 좌클릭하세요 (우클릭 / ESC 취소)`;
    } else if (state.interactionMode.type === 'use_consumable') {
      const slot = state.inventory.quickSlots[state.interactionMode.slotIndex];
      const itemName = slot?.itemId ? CONSUMABLE_MAP[slot.itemId].name : '소모품';
      banner = `🎯 [${itemName}] 위치 지정 모드 — 목표 지점을 좌클릭하세요 (우클릭 / ESC 취소)`;
    } else if (state.interactionMode.type === 'move_hero') {
      banner = '🧭 영웅 선택됨 — 도로(길) 위를 좌클릭 또는 우클릭하여 영웅 이동';
    }
    if (!banner) return;

    ctx.save();
    const w = 540;
    const x = (state.map.width - w) / 2;
    this.drawRoundedRect(x, 54, w, 32, 9);
    ctx.fillStyle = 'rgba(34, 24, 16, 0.9)';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(banner, state.map.width / 2, 74);
    ctx.restore();
  }

  private drawHealthBar(
    cx: number,
    y: number,
    width: number,
    height: number,
    ratio: number,
    fillColor: string,
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(cx - width / 2 - 1, y - 1, width + 2, height + 2);
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(cx - width / 2, y, width, height);
    ctx.fillStyle = fillColor;
    ctx.fillRect(cx - width / 2, y, width * clamped, height);
  }

  private drawRoundedRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private getEnemySpriteKey(
    archetype: 'normal' | 'armored' | 'magic_resist' | 'ranged' | 'flying' | 'rusher' | 'boss',
  ): SpriteKey {
    switch (archetype) {
      case 'armored':
        return 'enemy_knight';
      case 'magic_resist':
        return 'enemy_acolyte';
      case 'flying':
        return 'enemy_harpy';
      case 'boss':
        return 'enemy_boss';
      default:
        return 'enemy_goblin';
    }
  }

  public getBakedArt(state: GameState): BakedMapArt {
    this.ensureBakedTerrain(state);
    return this.bakedArt!;
  }

  public drawHeroSpriteToAtlas(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    state: GameState,
    originX: number,
    originY: number,
    scale: number,
  ): { topOffset: number } {
    const hAnim = this.anim.getUnitAnim('hero', hero.position);
    const originalHeroImg =
      hero.configId === 'baldur' && this.assets.getSource('hero_tank') === 'local'
        ? this.assets.getSprite('hero_tank')
        : hero.configId === 'alchemist' && this.assets.getSource('hero_alchemist') === 'local'
          ? this.assets.getSprite('hero_alchemist')
          : null;
    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);
    ctx.translate(-hero.position.x, -hero.position.y);
    const bounds = this.heroArt.drawHero(
      ctx,
      hero,
      hAnim,
      false,
      state.elapsedTime,
      originalHeroImg,
      true,
    );
    ctx.restore();
    return { topOffset: Math.max(20, hero.position.y - bounds.topY) };
  }

  public drawSoldierSpriteToAtlas(
    ctx: CanvasRenderingContext2D,
    soldier: SoldierInstance,
    state: GameState,
    originX: number,
    originY: number,
    scale: number,
  ): { topOffset: number } {
    const sAnim = this.anim.getUnitAnim(soldier.id, soldier.position);
    const key: SpriteKey = soldier.isGolem ? 'unit_golem' : 'unit_soldier';
    let topOffset = soldier.isGolem ? 44 : 32;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);

    if (soldier.isBarricade) {
      // Fortified stone & iron Guardian Barricade (no flat ground oval shadow)
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-22, -22, 44, 24, 5);
      ctx.fill();
      ctx.stroke();

      for (const mx of [-18, -5, 8]) {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(mx, -29, 10, 8);
        ctx.strokeRect(mx, -29, 10, 8);
      }

      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(9, -14);
      ctx.lineTo(7, -3);
      ctx.lineTo(0, 1);
      ctx.lineTo(-7, -3);
      ctx.lineTo(-9, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      topOffset = 34;
    } else if (soldier.heroCloneId) {
      const cloneHeroLike = {
        ...(state.hero ?? {}),
        configId: soldier.heroCloneId,
        level: soldier.heroCloneLevel ?? 1,
        xp: soldier.heroCloneXp ?? 0,
        xpToNext: soldier.heroCloneXpToNext ?? 45,
        position: { ...soldier.position },
        moveTarget: null,
        hp: soldier.hp,
        maxHp: soldier.maxHp,
        isAlive: true,
        respawnTimer: 0,
        attackCooldown: soldier.attackCooldown,
        outOfCombatTimer: soldier.outOfCombatTimer,
        skillCooldowns: [0, 0, 0] as [number, number, number],
        engagedEnemyIds: soldier.engagedEnemyId ? [soldier.engagedEnemyId] : [],
        targetEnemyId: soldier.engagedEnemyId,
        consecutiveTargetId: null,
        consecutiveHits: 0,
        passiveBuffTimer: 0,
        damageReductionTimer: 0,
        bladeDanceTimer: 0,
        terrakBonusDamage: 0,
        terrakBonusSkillPct: 0,
        terrakWallTimer: 0,
        compassCharge: 0,
        rewindUsedThisWave: false,
        rewindHistory: [],
        adaptiveResistType: null,
        equippedItemIds: [null, null, null, null] as [null, null, null, null],
      } as HeroInstance;
      const cloneImg =
        soldier.heroCloneId === 'baldur' && this.assets.getSource('hero_tank') === 'local'
          ? this.assets.getSprite('hero_tank')
          : soldier.heroCloneId === 'alchemist' && this.assets.getSource('hero_alchemist') === 'local'
            ? this.assets.getSprite('hero_alchemist')
            : null;
      ctx.translate(-soldier.position.x, -soldier.position.y);
      const bounds = this.heroArt.drawHero(ctx, cloneHeroLike, sAnim, false, state.elapsedTime, cloneImg, true);
      topOffset = Math.max(24, soldier.position.y - bounds.topY);
    } else if (this.assets.getSource(key) === 'local') {
      const img = this.assets.getSprite(key);
      if (img) {
        const sz = soldier.isGolem ? 40 : 32;
        ctx.drawImage(img, -sz / 2, -sz, sz, sz);
        topOffset = sz;
      }
    } else {
      ctx.translate(-soldier.position.x, -soldier.position.y);
      const bounds = this.soldierArt.drawSoldier(ctx, soldier, sAnim, state.elapsedTime, true);
      topOffset = Math.max(24, soldier.position.y - bounds.topY);
    }

    ctx.restore();
    return { topOffset };
  }

  public drawEnemySpriteToAtlas(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    time: number,
    originX: number,
    originY: number,
    scale: number,
  ): { topOffset: number; isBoss: boolean; auraColor: string | null } {
    const cfg = ENEMY_MAP[enemy.configId];
    if (!cfg) {
      return { topOffset: 24, isBoss: false, auraColor: null };
    }

    const eAnim = this.anim.getUnitAnim(enemy.id, enemy.position);
    const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');

    let hellgateScale = 1;
    let hellgateAlpha = 1;
    let hellgateSpin = 0;
    if (enemy.hellgateTimer !== undefined && enemy.hellgateDuration) {
      const totalP = Math.max(0, Math.min(1, 1 - enemy.hellgateTimer / enemy.hellgateDuration));
      const pullP = totalP < 0.22 ? 0 : (totalP - 0.22) / 0.78;
      hellgateScale = Math.max(0.06, 1 - Math.pow(pullP, 1.35) * 0.92);
      hellgateAlpha = Math.max(0, 1 - Math.pow(pullP, 2.2) * 0.85);
      hellgateSpin = pullP * 1.8;
    }

    const enemyKey: SpriteKey =
      enemy.configId === 'iron_overlord'
        ? 'boss_phantom_lord'
        : enemy.configId === 'abyssal_archmage'
          ? 'boss_archmage_lord'
          : enemy.configId === 'pirate_lord'
            ? 'boss_pirate_lord'
            : enemy.configId === 'medusa'
              ? 'boss_medusa'
              : enemy.configId === 'skeleton_warrior'
                ? 'necro_skeleton_warrior'
                : enemy.configId === 'zombie_brute'
                  ? 'necro_zombie_boss'
                  : enemy.configId === 'skeleton_mage'
                    ? 'necro_skeleton_mage'
                    : enemy.configId === 'zombie_runner'
                      ? 'necro_zombie_runner'
                      : enemy.configId === 'gargoyle_fiend'
                        ? 'necro_gargoyle'
                        : enemy.configId === 'necrolord'
                          ? 'necro_overlord'
                          : enemy.configId === 'banshee'
                            ? 'necro_banshee'
                            : enemy.configId === 'mecha_scout'
                              ? 'mecha_scout'
                              : enemy.configId === 'mecha_tank'
                                ? 'mecha_tank'
                                : enemy.configId === 'mecha_sniper'
                                  ? 'mecha_sniper'
                                  : enemy.configId === 'mecha_striker'
                                    ? 'mecha_striker'
                                    : enemy.configId === 'mecha_drone'
                                      ? 'mecha_drone'
                                      : enemy.configId === 'mecha_overlord'
                                        ? 'mecha_overlord'
                                        : this.getEnemySpriteKey(enemy.archetype);

    const isCustomThemedEnemy =
      enemy.configId === 'magma_slime' ||
      enemy.configId === 'obsidian_golem' ||
      enemy.configId === 'flame_acolyte' ||
      enemy.configId === 'ash_drake' ||
      enemy.configId === 'pyro_bomber' ||
      enemy.configId === 'ignis_colossus' ||
      enemy.configId === 'ice_elemental' ||
      enemy.configId === 'yeti_guardian' ||
      enemy.configId === 'ice_monolith' ||
      enemy.configId === 'ice_wyvern' ||
      enemy.configId === 'yeti_hunter' ||
      enemy.configId === 'frost_emperor';

    let topOffset = enemy.radius * 2 + 16;
    let isBoss = enemy.archetype === 'boss';
    let auraColor: string | null = null;

    ctx.save();
    ctx.translate(originX, originY);
    if (hellgateScale < 0.999) {
      ctx.globalAlpha = hellgateAlpha;
      ctx.rotate(hellgateSpin);
      ctx.scale(hellgateScale, hellgateScale);
    }
    ctx.scale(scale, scale);

    if (enemy.isFrog) {
      ctx.translate(-enemy.position.x - eAnim.knockX, -enemy.position.y - eAnim.knockY);
      const metrics = this.enemyArt.drawEnemy(ctx, enemy, eAnim, time);
      topOffset = Math.max(18, enemy.position.y - metrics.topY);
      isBoss = false;
    } else if (enemy.configId === 'medusa' && this.medusaRig.isReady()) {
      isBoss = true;
      auraColor = '#10b981';
      topOffset = this.medusaRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'pirate_lord' && this.pirateBossRig.isReady()) {
      isBoss = true;
      auraColor = '#14b8a6';
      topOffset = this.pirateBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'frost_emperor' && this.frostEmperorRig.isReady()) {
      isBoss = true;
      auraColor = '#38bdf8';
      topOffset = this.frostEmperorRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'frost_titan' && this.frostTitanRig.isReady()) {
      isBoss = true;
      auraColor = '#0ea5e9';
      topOffset = this.frostTitanRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'ice_elemental' && this.iceGruntRig.isReady()) {
      topOffset = this.iceGruntRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'yeti_hunter' && this.yetiHunterRig.isReady()) {
      topOffset = this.yetiHunterRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'ice_wyvern' && this.iceWyvernRig.isReady()) {
      topOffset = this.iceWyvernRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'ice_monolith' && this.iceMageRig.isReady()) {
      topOffset = this.iceMageRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'yeti_guardian' && this.iceRamRig.isReady()) {
      topOffset = this.iceRamRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.necroRig.isReady(enemy.configId)) {
      if (enemy.configId === 'zombie_brute' || enemy.configId === 'necrolord') {
        isBoss = true;
        auraColor = '#22d3ee';
      }
      topOffset = this.necroRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.desertRig.isReady(enemy.configId)) {
      if (enemy.configId === 'egypt_pharaoh' || enemy.configId === 'egypt_sphinx') {
        isBoss = true;
        auraColor = '#f59e0b';
      }
      topOffset = this.desertRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.abyssalRig.isReady(enemy.configId)) {
      if (enemy.configId === 'abyss_kraken' || enemy.configId === 'abyss_leviathan') {
        isBoss = true;
        auraColor = enemy.configId === 'abyss_kraken' ? '#67e8f9' : '#22d3ee';
      }
      topOffset = this.abyssalRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.mechanicRig.isReady(enemy.configId)) {
      if (enemy.configId === 'mecha_overlord') {
        isBoss = true;
        auraColor = '#f97316';
      }
      topOffset = this.mechanicRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.highlandRig.isReady(enemy.configId)) {
      topOffset = this.highlandRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'ignis_colossus' && this.ignisBossRig.isReady()) {
      isBoss = true;
      auraColor = '#f97316';
      topOffset = this.ignisBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'caldera_colossus' && this.calderaBossRig.isReady()) {
      isBoss = true;
      auraColor = '#f97316';
      topOffset = this.calderaBossRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (enemy.configId === 'ash_drake' && this.ashDrakeRig.isReady()) {
      topOffset = this.ashDrakeRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (this.volcanicRig.isReady(enemy.configId)) {
      topOffset = this.volcanicRig.draw(ctx, enemy, eAnim, time, isFrozen);
    } else if (
      (enemy.configId === 'iron_overlord' || enemy.configId === 'abyssal_archmage') &&
      this.bossRig.isReady(enemy.configId)
    ) {
      isBoss = true;
      auraColor = enemy.configId === 'abyssal_archmage' ? '#c084fc' : '#22d3ee';
      topOffset = this.bossRig.drawBoss(ctx, enemy, eAnim, time, isFrozen);
    } else if (!isCustomThemedEnemy && this.assets.getSource(enemyKey) === 'local') {
      const img = this.assets.getSprite(enemyKey);
      if (img) {
        const isCustomBoss =
          enemy.configId === 'iron_overlord' ||
          enemy.configId === 'abyssal_archmage' ||
          enemy.configId === 'pirate_lord' ||
          enemy.configId === 'medusa' ||
          enemy.configId === 'zombie_brute' ||
          enemy.configId === 'necrolord' ||
          enemy.configId === 'mecha_overlord';
        isBoss = isBoss || isCustomBoss;
        if (isCustomBoss) {
          auraColor =
            enemy.configId === 'abyssal_archmage'
              ? '#c084fc'
              : enemy.configId === 'mecha_overlord'
                ? '#f97316'
                : '#22d3ee';
        }
        const isThemedSvg = enemyKey.startsWith('necro_') || enemyKey.startsWith('mecha_');
        const isMechaSvg = enemyKey.startsWith('mecha_');
        const sz =
          (isCustomBoss
            ? isThemedSvg
              ? 166
              : 192
            : isThemedSvg
              ? enemy.radius * 5.0
              : enemy.radius * 2.2) * (isMechaSvg ? 1.12 : 1);
        const drawW =
          (enemy.configId === 'pirate_lord' || isThemedSvg) && img.naturalHeight > 0
            ? sz * (img.naturalWidth / img.naturalHeight)
            : sz;
        const filteredImg = getFilteredSprite(
          img,
          enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal',
        );
        ctx.scale(eAnim.facingLeft ? -1 : 1, 1);
        if (enemy.configId === 'mecha_sniper') {
          ctx.scale(-1, 1);
        }
        ctx.drawImage(filteredImg, -drawW / 2, -sz, drawW, sz);
        topOffset = sz;
      }
    } else {
      // Fallback procedural art (for flying units, compensate internal +44 altitude so 3D card owns elevation)
      const flyComp = enemy.isFlying ? 44 : 0;
      ctx.translate(-enemy.position.x - eAnim.knockX, -enemy.position.y - eAnim.knockY + flyComp);
      const metrics = this.enemyArt.drawEnemy(ctx, enemy, eAnim, time);
      topOffset = Math.max(20, enemy.position.y - flyComp - metrics.topY);
    }

    ctx.restore();
    return { topOffset, isBoss, auraColor };
  }

  static screenToWorld(
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    logicalWidth: number,
    logicalHeight: number,
    cachedRect?: { left: number; top: number; width: number; height: number } | null,
  ): Vec2 {
    const rect = cachedRect && cachedRect.width > 0 && cachedRect.height > 0
      ? cachedRect
      : canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * logicalWidth,
      y: ((clientY - rect.top) / rect.height) * logicalHeight,
    };
  }
}
