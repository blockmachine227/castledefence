import type { AssetManager, SpriteKey } from '../assets/AssetManager';
import {
  CONSUMABLE_MAP,
  ENEMY_MAP,
  EQUIPMENT_MAP,
  HERO_MAP,
  getReinforcementStats,
  getTowerStats,
} from '../config';
import type { PathSystem } from '../core/PathSystem';
import type {
  EnemyInstance,
  GameState,
  HeroInstance,
  TowerInstance,
  Vec2,
} from '../types';
import type { AnimationController } from './AnimationController';
import type { Camera } from './Camera';
import {
  drawCartoonBuildPlot,
  drawCartoonSoldier,
} from './CartoonSprites';
import { EnemyArtRenderer } from './EnemyArtRenderer';
import { HeroArtRenderer } from './HeroArtRenderer';
import {
  type BakedMapArt,
  bakeMapTerrain,
  drawBakedProp25D,
  drawFortress25D,
} from './MapArtBaker';
import { TowerArtRenderer } from './TowerArtRenderer';
import type { VFXSystem } from './VFXSystem';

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
  }

  private ensureBakedTerrain(state: GameState): void {
    if (this.bakedArt && this.bakedMapId === state.map.id) return;
    this.bakedArt = bakeMapTerrain(state.map);
    this.bakedMapId = state.map.id;
  }

  render(state: GameState): void {
    this.ensureBakedTerrain(state);
    const ctx = this.ctx;
    const baked = this.bakedArt!;

    ctx.save();
    // 1. Dynamic Spring Camera Transform (Damped Harmonic Screen Shake + Zoom Pulse)
    this.camera.applyTransform(ctx);

    // 2. Ground Plane (3D Beveled Terrain, Animated Water, Persistent Decals, Build Plots, Telegraphs)
    ctx.drawImage(baked.groundCanvas, 0, 0);
    this.drawAnimatedRiverSparkles(state);
    this.vfx.renderGroundDecals(ctx);
    this.drawPathFlowArrows(state);
    this.drawChokePoints(state);
    this.drawPortalLabels(state);
    this.drawBuildNodes(state);
    this.drawSelectionRanges(state);
    this.drawRallyPreview(state);
    this.drawConsumablePreview(state);
    this.drawReinforcementPreview(state);
    this.drawSkillPreview(state);
    this.drawZones(state);
    this.drawProjectileGroundShadowsAndTelegraphs(state);

    // 3. Unified 2.5D Y-Sorted Scene Pass (Trees, 3D Cliffs, Ruins, Fortress, Towers, Hero, Soldiers, Ground Enemies!)
    this.drawYSortedWorld(state, baked);

    // 4. Airborne & Foreground VFX Pass (Flying Enemies, Rally Flags, Projectiles, Lightning, Slash Arcs, Particles, Damage Numbers)
    this.drawFlyingEnemies(state);
    this.drawRallyFlags(state);
    this.drawProjectiles(state);
    this.drawEffects(state);
    this.vfx.renderForegroundVfx(ctx);
    this.drawParticles(state);
    this.drawFloatingTexts(state);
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

    // Medieval Citadel Castle at exit
    const exit = state.map.exitPoint;
    queue.push({
      sortY: exit.y + 38,
      draw: (c) => {
        if (this.assets.getSource('castle') === 'local') {
          const sprite = this.assets.getSprite('castle');
          if (sprite) {
            c.drawImage(sprite, exit.x - 32, exit.y - 40, 64, 80);
            return;
          }
        }
        drawFortress25D(c, exit.x, exit.y, state.lives, time);
      },
    });

    // Built Towers (with rotating turrets, spring recoil & muzzle flash)
    for (const tower of state.towers) {
      const isSelected =
        state.selection.kind === 'tower' && state.selection.towerId === tower.id;
      const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
      const key = this.getTowerSpriteKey(tower);
      const tAnim = this.anim.getTowerAnim(tower.id);

      queue.push({
        sortY: tower.position.y + 10,
        draw: (c) => {
          if (this.assets.getSource(key) === 'local') {
            const img = this.assets.getSprite(key);
            if (img) {
              c.drawImage(img, tower.position.x - 28, tower.position.y - 34, 56, 56);
              return;
            }
          }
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

    // Allied Soldiers, Mercenaries, & Sorcerer Rock Golem
    for (const soldier of state.soldiers) {
      if (!soldier.isAlive) continue;
      const sAnim = this.anim.getUnitAnim(soldier.id, soldier.position);
      const key: SpriteKey = soldier.isGolem ? 'unit_golem' : 'unit_soldier';
      queue.push({
        sortY: soldier.position.y + 7,
        draw: (c) => {
          if (this.assets.getSource(key) === 'local') {
            const img = this.assets.getSprite(key);
            if (img) {
              const sz = soldier.isGolem ? 32 : 22;
              c.drawImage(img, soldier.position.x - sz / 2, soldier.position.y - sz / 2, sz, sz);
            }
          } else {
            drawCartoonSoldier(c, soldier, sAnim);
          }

          this.drawHealthBar(
            soldier.position.x + sAnim.lungeX,
            soldier.position.y + sAnim.lungeY - (soldier.isGolem ? 21 : 17),
            soldier.isGolem ? 32 : 22,
            4,
            soldier.hp / soldier.maxHp,
            soldier.isGolem ? '#fb923c' : '#4ade80',
          );

          if (soldier.isTemporary && soldier.remainingLifetime !== undefined && soldier.maxLifetime) {
            this.drawHealthBar(
              soldier.position.x + sAnim.lungeX,
              soldier.position.y + sAnim.lungeY + 11,
              22,
              2.8,
              soldier.remainingLifetime / soldier.maxLifetime,
              '#c4b5fd',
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

    // Hero
    if (state.hero) {
      const hero = state.hero;
      const heroSortY = hero.isAlive ? hero.position.y + 11 : state.map.heroSpawnPoint.y + 11;
      queue.push({
        sortY: heroSortY,
        draw: () => this.drawHero(hero, state),
      });
    }

    // True 2.5D Painter's Algorithm Y-Sort!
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
      const altitude = Math.max(0, gy - p.position.y);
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
    const ctx = this.ctx;
    for (const river of state.map.rivers) {
      if (river.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      river.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.setLineDash([14, 24]);
      ctx.lineDashOffset = -(state.elapsedTime * 28);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.58)';
      ctx.lineWidth = 3;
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
      ctx.fillStyle = '#b0a89b';
      ctx.fillRect(-halfL + 2, -halfW + 1, bridge.length - 4, bridge.width - 2);
      ctx.strokeStyle = '#6b645c';
      ctx.lineWidth = 1.6;
      for (let x = -halfL + 10; x < halfL - 2; x += 13) {
        ctx.beginPath();
        ctx.moveTo(x, -halfW + 3);
        ctx.lineTo(x, halfW - 3);
        ctx.stroke();
      }
      ctx.restore();
    }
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
        ctx.strokeStyle = 'rgba(92, 62, 24, 0.36)';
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

  private drawChokePoints(state: GameState): void {
    const ctx = this.ctx;
    const list =
      state.map.chokePoints.length > 0 ? state.map.chokePoints : [state.map.chokePoint];

    for (const cp of list) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cp.position.x, cp.position.y, cp.radius, 0, Math.PI * 2);
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = 'rgba(255, 244, 179, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(cp.label, cp.position.x, cp.position.y - cp.radius - 7);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(cp.label, cp.position.x, cp.position.y - cp.radius - 7);
      ctx.restore();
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
    const occupiedNodeIds = new Set(state.towers.map((t) => t.nodeId));
    for (const node of state.map.buildNodes) {
      if (occupiedNodeIds.has(node.id)) continue;
      const isSelected =
        state.selection.kind === 'node' && state.selection.nodeId === node.id;
      const isHovered = state.hoveredNodeId === node.id;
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

    if (state.selection.kind === 'tower') {
      const selectedTowerId = state.selection.towerId;
      const tower = state.towers.find((t) => t.id === selectedTowerId);
      if (tower) {
        const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
        const baseRadius =
          tower.type === 'barracks' ? (stats.rallyRange ?? stats.range) : stats.range;
        const radius =
          tower.type === 'archer'
            ? Math.round(baseRadius * state.modifiers.archerRangeMult)
            : baseRadius;
        ctx.save();
        ctx.beginPath();
        ctx.arc(tower.position.x, tower.position.y, radius, 0, Math.PI * 2);
        ctx.fillStyle =
          tower.type === 'barracks'
            ? 'rgba(59, 130, 246, 0.16)'
            : 'rgba(254, 240, 138, 0.14)';
        ctx.fill();
        ctx.strokeStyle =
          tower.type === 'barracks'
            ? 'rgba(37, 99, 235, 0.85)'
            : 'rgba(250, 204, 21, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.restore();
      }
    } else if (state.selection.kind === 'hero' && state.hero && state.hero.isAlive) {
      const cfg = HERO_MAP[state.hero.configId];
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        state.hero.position.x,
        state.hero.position.y,
        Math.max(cfg.stats.attackRange, 68),
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(56, 189, 248, 0.13)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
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
    ctx.arc(resolved.point.x, resolved.point.y, 16, 0, Math.PI * 2);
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
    const pos = state.hoveredWorldPos;

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    ctx.fillStyle =
      slot.itemId === 'frost_bomb'
        ? 'rgba(56, 189, 248, 0.28)'
        : slot.itemId === 'thunder_scroll'
          ? 'rgba(250, 204, 21, 0.24)'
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
    ctx.strokeText(txt, pos.x, pos.y - radius - 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, pos.x, pos.y - radius - 8);
    ctx.restore();
  }

  private drawReinforcementPreview(state: GameState): void {
    if (state.interactionMode.type !== 'cast_reinforcement' || !state.hoveredWorldPos) return;
    const rf = state.reinforcement;
    const cfg = getReinforcementStats(rf.level, rf.branch);
    let pos = state.hoveredWorldPos;
    const proj = this.pathSystem.projectToNearestPath(pos);
    if (proj.distanceFromQuery <= 65) {
      pos = proj.point;
    }

    const ctx = this.ctx;
    ctx.save();

    if (cfg.rangedAttackRange > 0) {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, cfg.rangedAttackRange, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const summonR = 54;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, summonR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(167, 139, 250, 0.26)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = cfg.color;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    const txt = `${cfg.icon} ${cfg.name} 배치`;
    ctx.strokeText(txt, pos.x, pos.y - summonR - 8);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(txt, pos.x, pos.y - summonR - 8);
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
    ctx.arc(hero.position.x, hero.position.y, skill.range, 0, Math.PI * 2);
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
      ctx.arc(clampedTarget.x, clampedTarget.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      const r = skill.radius ?? 90;
      ctx.beginPath();
      ctx.arc(clampedTarget.x, clampedTarget.y, r, 0, Math.PI * 2);
      // Meteor displays pulsing crimson danger telegraph circle!
      ctx.fillStyle =
        skill.id === 'meteor_strike'
          ? 'rgba(239, 68, 68, 0.28)'
          : 'rgba(249, 115, 22, 0.22)';
      ctx.fill();
      ctx.strokeStyle = skill.id === 'meteor_strike' ? '#ef4444' : cfg.accentColor;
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
      ctx.beginPath();
      ctx.arc(zone.position.x, zone.position.y, zone.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.2)';
      ctx.fill();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI * 2) / 10 + state.elapsedTime * 1.6;
        const distR = (i * 29 + state.elapsedTime * 75) % (zone.radius * 0.85);
        const ax = zone.position.x + Math.cos(angle) * distR;
        const ay = zone.position.y + Math.sin(angle) * distR;
        ctx.beginPath();
        ctx.moveTo(ax - 3, ay - 13);
        ctx.lineTo(ax, ay);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(
        zone.position.x,
        zone.position.y,
        zone.radius + 4,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * ratio,
      );
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3.2;
      ctx.stroke();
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

    if (hero.configId === 'baldur') {
      ctx.beginPath();
      ctx.arc(hero.position.x, hero.position.y, 150, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    if (state.inventory.equipmentSlots.includes('ring_of_greed')) {
      const greedRadius = EQUIPMENT_MAP.ring_of_greed.bonuses.auraGoldRadius ?? 210;
      ctx.beginPath();
      ctx.arc(hero.position.x, hero.position.y, greedRadius, 0, Math.PI * 2);
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const x = hero.position.x + hAnim.lungeX;
    const y = hero.position.y + hAnim.lungeY;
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

    const heroKey = this.getHeroSpriteKey(cfg.role);
    if (this.assets.getSource(heroKey) === 'local') {
      const img = this.assets.getSprite(heroKey);
      if (img) {
        ctx.drawImage(img, x - 22, y - 24, 44, 44);
      }
    } else {
      this.heroArt.drawHero(ctx, hero, hAnim, isSelected, state.elapsedTime);
    }

    this.drawHealthBar(x, y - 42, 44, 5.5, hero.hp / hero.maxHp, '#38bdf8');
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.88)';
    ctx.lineWidth = 3;
    const shortName = cfg.name.split(' ')[0];
    const nameLabel = hero.level >= 10 ? `★Lv.${hero.level} ${shortName}` : `Lv.${hero.level} ${shortName}`;
    ctx.strokeText(nameLabel, x, y + 26);
    ctx.fillStyle = hero.level >= 10 ? '#fde047' : '#fef3c7';
    ctx.fillText(nameLabel, x, y + 26);

    ctx.restore();
  }

  private drawSingleEnemy(enemy: EnemyInstance, time: number): void {
    const cfg = ENEMY_MAP[enemy.configId];
    if (!cfg) return;

    const ctx = this.ctx;
    const eAnim = this.anim.getUnitAnim(enemy.id, enemy.position);
    const enemyKey = this.getEnemySpriteKey(enemy.archetype);

    let drawX = enemy.position.x + eAnim.knockX;
    let topY = enemy.position.y - enemy.radius - 12;
    let bottomY = enemy.position.y + enemy.radius + 10;

    if (this.assets.getSource(enemyKey) === 'local') {
      const img = this.assets.getSprite(enemyKey);
      if (img) {
        const drawY = enemy.isFlying ? enemy.position.y - 36 : enemy.position.y;
        const sz = enemy.radius * 2.2;
        ctx.drawImage(img, drawX - sz / 2, drawY - sz / 2, sz, sz);
        topY = drawY - enemy.radius - 10;
        bottomY = drawY + enemy.radius + 10;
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

    if (isBoss) {
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.lineWidth = 3.2;
      const bossTag =
        enemy.configId === 'abyssal_archmage'
          ? '👑 심연의 대마법사'
          : '👑 강철의 군주';
      ctx.strokeText(bossTag, drawX, bottomY + 12);
      ctx.fillStyle = enemy.configId === 'abyssal_archmage' ? '#f0abfc' : '#fde047';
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

    const barW = isBoss ? 68 : 28;
    const barColor =
      enemy.configId === 'abyssal_archmage'
        ? '#c026d3'
        : isBoss
          ? '#f43f5e'
          : '#ef4444';
    this.drawHealthBar(
      drawX,
      topY - 8,
      barW,
      isBoss ? 7 : 4.5,
      enemy.hp / enemy.maxHp,
      barColor,
    );
    ctx.restore();
  }

  private drawProjectiles(state: GameState): void {
    const ctx = this.ctx;
    for (const p of state.projectiles) {
      ctx.save();

      // Smooth fading motion trail
      if (p.trail.length >= 2 && p.kind !== 'beam') {
        for (let i = 1; i < p.trail.length; i++) {
          const ratio = i / p.trail.length;
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          ctx.strokeStyle = p.kind === 'shell' ? '#fb923c' : p.color;
          ctx.globalAlpha = ratio * (p.kind === 'shell' ? 0.6 : 0.78);
          ctx.lineWidth = (p.kind === 'shell' || p.kind === 'missile' ? 6 : 3.2) * ratio;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      if (p.kind === 'beam') {
        ctx.beginPath();
        ctx.moveTo(p.origin.x, p.origin.y);
        ctx.lineTo(p.targetPos.x, p.targetPos.y);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 8.5;
        ctx.globalAlpha = 0.52;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (p.kind === 'arrow' || (p.kind === 'hero_shot' && p.damageType !== 'magic')) {
        const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
        const angle = Math.atan2(p.position.y - prev.y, p.position.x - prev.x);
        ctx.translate(p.position.x, p.position.y);
        ctx.rotate(angle);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(3, -3.5);
        ctx.lineTo(3, 3.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'shell' || p.kind === 'missile') {
        // Flaming airborne cannonball / missile
        ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, p.kind === 'shell' ? 11 : 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, p.kind === 'shell' ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#1c1917';
        ctx.fill();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Glowing magic bolt / spinning axe
        ctx.fillStyle = 'rgba(216, 180, 254, 0.4)';
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, 2.3, 0, Math.PI * 2);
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
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.36)';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (fx.kind === 'heal') {
        const r = fx.radius * (0.35 + 0.65 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
        ctx.fill();
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      } else if (fx.kind === 'frost_burst') {
        const r = fx.radius * (0.3 + 0.7 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      } else if (fx.kind === 'horn_wave') {
        const r = fx.radius * (0.25 + 0.75 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.8;
        ctx.stroke();
      } else if (fx.kind === 'summon_burst') {
        const r = fx.radius * (0.35 + 0.65 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(167, 139, 250, 0.32)';
        ctx.fill();
        ctx.strokeStyle = '#ddd6fe';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if ((fx.kind === 'line_beam' || fx.kind === 'dash_slash') && fx.endPosition) {
        ctx.beginPath();
        ctx.moveTo(fx.position.x, fx.position.y);
        ctx.lineTo(fx.endPosition.x, fx.endPosition.y);
        ctx.lineCap = 'round';
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.radius * (1 - progress * 0.5);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, fx.radius * 0.28 * (1 - progress));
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

          // Scorching magma fireball gradient
          const blastGrad = ctx.createRadialGradient(x, y, 4, x, y, r);
          blastGrad.addColorStop(0, `rgba(255, 255, 255, ${0.9 * postAlpha})`);
          blastGrad.addColorStop(0.32, `rgba(253, 224, 71, ${0.78 * postAlpha})`);
          blastGrad.addColorStop(0.68, `rgba(249, 115, 22, ${0.55 * postAlpha})`);
          blastGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = blastGrad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();

          // Outer blazing shockwave ring
          ctx.globalAlpha = postAlpha;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 5.5 * postAlpha;
          ctx.stroke();

          // Radiating fiery flare spikes
          for (let s = 0; s < 8; s++) {
            const ang = (s * Math.PI) / 4 + postT * 0.4;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * r * 0.35, y + Math.sin(ang) * r * 0.35);
            ctx.lineTo(x + Math.cos(ang) * r * 1.08, y + Math.sin(ang) * r * 1.08);
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 3 * postAlpha;
            ctx.stroke();
          }
        }
      } else if (fx.kind === 'vines') {
        const r = fx.radius * (0.5 + 0.5 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(22, 163, 74, 0.26)';
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([8, 4]);
        ctx.stroke();
      } else if (fx.kind === 'teleport') {
        const r = fx.radius * (0.3 + 0.7 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 70, 239, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (fx.kind === 'quake_slam') {
        // Giant Iron Overlord red-and-gold double Earthquake Shockwave!
        const ease = 1 - Math.pow(1 - progress, 2.5);
        const rOuter = fx.radius * (0.12 + 0.88 * ease);
        const rInner = fx.radius * (0.08 + 0.62 * ease);

        ctx.beginPath();
        ctx.ellipse(fx.position.x, fx.position.y, rOuter, rOuter * 0.65, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 7 * (1 - progress * 0.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(fx.position.x, fx.position.y, rInner, rInner * 0.65, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4.5 * (1 - progress * 0.5);
        ctx.stroke();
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

        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(3, r * 0.85), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (fx.kind === 'blade_dance' || fx.kind === 'taunt_wave' || fx.kind === 'stun_burst') {
        const r = fx.radius * (0.4 + 0.6 * progress);
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          fx.kind === 'blade_dance'
            ? 'rgba(239, 68, 68, 0.26)'
            : fx.kind === 'taunt_wave'
              ? 'rgba(250, 204, 21, 0.24)'
              : 'rgba(59, 130, 246, 0.28)';
        ctx.fill();
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3.2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(fx.position.x, fx.position.y, fx.radius * (0.35 + 0.65 * progress), 0, Math.PI * 2);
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
      const summary = preview
        ? isNorth
          ? preview.northSummary
          : preview.southSummary
        : '';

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

      // Floating Enemy Composition Preview Tooltip beside medallion
      ctx.save();
      const boxX = bx + 28;
      const boxY = by - 22;
      const sideLabel = isNorth ? '북부' : '남부';
      const title = waitingForStart
        ? `💀 [${sideLabel}] 해골 클릭 시 전투 시작!`
        : `[${sideLabel}] WAVE ${preview?.waveNumber ?? 1} 예고 (${secs}s)${preview?.hasBoss ? ' · BOSS!' : ''}`;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const maxW = Math.max(ctx.measureText(title).width, ctx.measureText(summary).width) + 20;
      this.drawRoundedRect(boxX, boxY, Math.max(165, maxW), 42, 8);
      ctx.fillStyle = 'rgba(28, 20, 14, 0.9)';
      ctx.fill();
      ctx.strokeStyle = waitingForStart
        ? '#fde047'
        : preview?.hasBoss
          ? '#fb7185'
          : '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = waitingForStart
        ? '#fef08a'
        : preview?.hasBoss
          ? '#fda4af'
          : '#fde047';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(title, boxX + 10, boxY + 16);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '10.5px system-ui, sans-serif';
      ctx.fillText(summary || '적 부대 접근 중', boxX + 10, boxY + 33);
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
    } else if (state.interactionMode.type === 'cast_reinforcement') {
      const cfg = getReinforcementStats(state.reinforcement.level, state.reinforcement.branch);
      banner = `${cfg.icon} [${cfg.name}] 배치 모드 — 길목을 좌클릭하세요 (우클릭 / ESC 취소)`;
    } else if (state.interactionMode.type === 'move_hero') {
      banner = '🧭 영웅 선택됨 — 도로(길) 위를 좌클릭 또는 우클릭하여 영웅 이동';
    }
    if (!banner) return;

    ctx.save();
    const w = 540;
    const x = (state.map.width - w) / 2;
    this.drawRoundedRect(x, 12, w, 32, 9);
    ctx.fillStyle = 'rgba(34, 24, 16, 0.9)';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(banner, state.map.width / 2, 32);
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

  private getTowerSpriteKey(tower: TowerInstance): SpriteKey {
    if (tower.tier === 4 && tower.specializationId) {
      return `tower_${tower.specializationId}` as SpriteKey;
    }
    return `tower_${tower.type}` as SpriteKey;
  }

  private getHeroSpriteKey(role: 'tank' | 'archer' | 'mage' | 'swordsman'): SpriteKey {
    return `hero_${role}` as SpriteKey;
  }

  private getEnemySpriteKey(
    archetype: 'normal' | 'armored' | 'magic_resist' | 'flying' | 'rusher' | 'boss',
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

  static screenToWorld(
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    logicalWidth: number,
    logicalHeight: number,
  ): Vec2 {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * logicalWidth,
      y: ((clientY - rect.top) / rect.height) * logicalHeight,
    };
  }
}
