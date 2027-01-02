import './style.css';
import { AssetManager } from './assets/AssetManager';
import { SoundManager } from './audio/SoundManager';
import { MAP_BY_ID, MAP_CONFIG } from './config';
import { GameEngine } from './core/GameEngine';
import { AnimationController } from './renderer/AnimationController';
import { Camera } from './renderer/Camera';
import { CanvasRenderer } from './renderer/CanvasRenderer';
import { ThreeHybridRenderer } from './renderer/three/ThreeHybridRenderer';
import { VFXSystem } from './renderer/VFXSystem';
import { UIController } from './ui/UIController';

const RENDER_MODE_STORAGE_KEY = 'cd_render_mode';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Root element #app not found');
}

const assets = new AssetManager();
assets.preloadAll();

const sound = new SoundManager();
const engine = new GameEngine();
const camera = new Camera(MAP_CONFIG.width, MAP_CONFIG.height);
const anim = new AnimationController();
const vfx = new VFXSystem();

engine.onSound((event) => sound.play(event));
engine.onJuice((ev) => {
  switch (ev.type) {
    case 'tower_fire':
      anim.onTowerFire(ev.towerId, ev.towerPos, ev.targetPos, ev.isHeavy);
      break;
    case 'melee_attack':
      anim.onMeleeAttack(ev.attackerId, ev.attackerPos, ev.targetPos, ev.isBoss);
      vfx.addSlashArc(ev.attackerPos, ev.targetPos, ev.color, ev.isHero || !!ev.isBoss);
      break;
    case 'ranged_attack':
      anim.onRangedAttack(ev.attackerId, ev.attackerPos, ev.targetPos);
      vfx.addRangedCastBurst(ev.attackerPos, ev.targetPos, ev.color, ev.isMagic);
      break;
    case 'hero_skill_cast':
      anim.onHeroSkillCast(ev.heroPos, ev.targetPos, ev.slot);
      vfx.addSkillCastAura(ev.heroPos, ev.color, ev.slot);
      break;
    case 'hero_passive_proc':
      anim.onHeroPassiveProc(ev.heroPos, ev.targetPos, ev.duration);
      break;
    case 'enemy_hit':
      anim.onEnemyHit(ev.enemyId, ev.enemyPos, ev.fromPos, ev.isCrit);
      vfx.addHitSparks(ev.enemyPos, ev.color, ev.isCrit);
      break;
    case 'enemy_killed':
      vfx.addBattleMark(ev.position, ev.color, ev.isBoss);
      break;
    case 'explosion':
      vfx.addExplosionJuice(ev.position, ev.radius, ev.isMeteor, ev.isAirburst);
      break;
    case 'ground_scorch':
      vfx.addCrater(ev.position, ev.radius, true);
      break;
    case 'camera_impulse':
      // Screen shake disabled globally
      break;
  }
});

const ui = new UIController(appRoot, engine, sound);
const canvas = ui.getCanvas();
const canvas3d = ui.getCanvas3D();
const canvasHud = ui.getCanvasHud();
const renderer = new CanvasRenderer(
  canvas,
  engine.getPathSystem(),
  assets,
  camera,
  anim,
  vfx,
);

let renderMode: '2d' | '3d' = (() => {
  try {
    const saved = localStorage.getItem(RENDER_MODE_STORAGE_KEY);
    if (saved === '2d' || saved === '3d') return saved;
  } catch {
    // ignore storage failures
  }
  return '3d';
})();

let threeRenderer: ThreeHybridRenderer | null = null;
try {
  threeRenderer = new ThreeHybridRenderer(
    canvas3d,
    canvasHud,
    renderer,
    engine.getPathSystem(),
    anim,
    vfx,
    () => {
      // Graceful fallback if WebGL context is ever lost
      applyRenderMode('2d');
    },
  );
} catch (err) {
  console.warn('[ThreeHybridRenderer] Falling back to 2D Canvas:', err);
  threeRenderer = null;
  renderMode = '2d';
}

// Canvas rect cache & per-frame mousemove throttling (prevents forced layout thrashing on mousemove)
let cachedCanvasRect: { left: number; top: number; width: number; height: number } | null = null;
const getActiveCanvas = (): HTMLCanvasElement =>
  renderMode === '3d' && threeRenderer ? canvas3d : canvas;

const refreshCanvasRect = () => {
  const active = getActiveCanvas();
  const r = active.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) {
    cachedCanvasRect = { left: r.left, top: r.top, width: r.width, height: r.height };
  }
};

function applyRenderMode(nextMode: '2d' | '3d'): void {
  const resolvedMode: '2d' | '3d' = nextMode === '3d' && threeRenderer ? '3d' : '2d';
  renderMode = resolvedMode;
  try {
    localStorage.setItem(RENDER_MODE_STORAGE_KEY, resolvedMode);
  } catch {
    // ignore storage failures
  }

  if (resolvedMode === '3d' && threeRenderer) {
    canvas.classList.add('hidden');
    canvas3d.classList.remove('hidden');
    canvasHud.classList.remove('hidden');
    ui.setWorldToScreenProjector((wx, wy) => {
      const p = threeRenderer!.projectWorldToNormalized(wx, wy, 0);
      return { pctX: p.nx * 100, pctY: p.ny * 100 };
    });
    threeRenderer.resize();
  } else {
    canvas3d.classList.add('hidden');
    canvasHud.classList.add('hidden');
    canvas.classList.remove('hidden');
    ui.setWorldToScreenProjector(null);
  }

  refreshCanvasRect();
  ui.setRenderMode(resolvedMode, threeRenderer?.getFps() ?? 60);
}

ui.setOnToggleRenderMode(() => {
  applyRenderMode(renderMode === '3d' ? '2d' : '3d');
});

applyRenderMode(renderMode);

// Unlock Web Audio cleanly on first user interaction
const unlockAudio = () => sound.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

// Sync UI immediately on state events
engine.subscribe((state) => {
  ui.sync(state);
});

const handleViewportResize = () => {
  refreshCanvasRect();
  if (renderMode === '3d' && threeRenderer) {
    threeRenderer.resize();
  }
};

refreshCanvasRect();
window.addEventListener('resize', handleViewportResize, { passive: true });
window.addEventListener('scroll', refreshCanvasRect, { passive: true });
canvas.closest('.canvas-wrapper')?.addEventListener('scroll', refreshCanvasRect, { passive: true });
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(handleViewportResize);
  ro.observe(canvas.closest('.canvas-stage') ?? canvas);
}

function clientToWorld(clientX: number, clientY: number) {
  const activeMap = MAP_BY_ID[engine.getState().selectedMapId] ?? MAP_CONFIG;
  if (renderMode === '3d' && threeRenderer) {
    return threeRenderer.screenToWorld(clientX, clientY, cachedCanvasRect);
  }
  return CanvasRenderer.screenToWorld(
    canvas,
    clientX,
    clientY,
    activeMap.width,
    activeMap.height,
    cachedCanvasRect,
  );
}

let pendingMouseClient: { x: number; y: number } | null = null;

function bindCanvasPointerEvents(targetCanvas: HTMLCanvasElement): void {
  targetCanvas.addEventListener(
    'mousemove',
    (e) => {
      pendingMouseClient = { x: e.clientX, y: e.clientY };
    },
    { passive: true },
  );

  targetCanvas.addEventListener('mouseleave', () => {
    pendingMouseClient = null;
    engine.setHoverPosition(null);
  });

  targetCanvas.addEventListener('click', (e) => {
    sound.unlock();
    refreshCanvasRect();
    engine.handleMapClick(clientToWorld(e.clientX, e.clientY), 'left');
  });

  targetCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    sound.unlock();
    refreshCanvasRect();
    engine.handleMapClick(clientToWorld(e.clientX, e.clientY), 'right');
  });
}

bindCanvasPointerEvents(canvas);
bindCanvasPointerEvents(canvas3d);

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  ) {
    return;
  }
  sound.unlock();
  if (e.key === ' ' || e.code === 'Space') {
    if (e.repeat) return;
    e.preventDefault();
    engine.togglePause();
  } else if (e.key === 'Escape') {
    engine.clearSelection();
  } else if (e.key === '1' || e.code === 'Digit1') {
    if (e.repeat) return;
    engine.toggleHeroSelection();
  } else if (e.key === '2' || e.code === 'Digit2') {
    engine.activateHeroSkill(1);
  } else if (e.key === '3' || e.code === 'Digit3') {
    engine.activateHeroSkill(2);
  } else if (e.key === '4' || e.code === 'Digit4') {
    engine.activateHeroSkill(3);
  } else if (e.key === '5' || e.code === 'Digit5') {
    engine.activateQuickSlot(0);
  } else if (e.key === '6' || e.code === 'Digit6') {
    engine.activateQuickSlot(1);
  } else if (e.key === '7' || e.code === 'Digit7') {
    engine.activateQuickSlot(2);
  } else if (e.code === 'KeyQ' || e.key.toLowerCase() === 'q' || e.key === 'ㅂ') {
    if (e.repeat) return;
    e.preventDefault();
    engine.openOverlay('inventory');
  } else if (e.code === 'KeyW' || e.key.toLowerCase() === 'w' || e.key === 'ㅈ') {
    if (e.repeat) return;
    e.preventDefault();
    engine.openOverlay('shop');
  } else if (e.code === 'KeyE' || e.key.toLowerCase() === 'e' || e.key === 'ㄷ') {
    if (e.repeat) return;
    e.preventDefault();
    engine.openOverlay('affinity');
  } else if (e.code === 'KeyM' || e.key.toLowerCase() === 'm' || e.key === 'ㅡ') {
    if (e.repeat) return;
    sound.toggleMute();
    ui.sync(engine.getState(), true);
  } else if (e.code === 'KeyV' || e.key.toLowerCase() === 'v' || e.key === 'ㅍ') {
    if (e.repeat) return;
    applyRenderMode(renderMode === '3d' ? '2d' : '3d');
  }
});

// Main 60fps loop: simulation (with hit-stop) + real-time Anim/VFX + 2D or 2.5D GPU 3D Render
let lastTime = performance.now();
let lastMapDims = '';
let prevPhase = engine.getState().phase;
let fpsTimer = 0;
const canvasStageEl = canvas.closest('.canvas-stage') as HTMLElement | null;
function loop(now: number): void {
  const realDt = (now - lastTime) / 1000;
  lastTime = now;

  const currentMap = MAP_BY_ID[engine.getState().selectedMapId] ?? MAP_CONFIG;
  const dimsKey = `${currentMap.width}x${currentMap.height}`;
  if (dimsKey !== lastMapDims && canvasStageEl) {
    lastMapDims = dimsKey;
    canvasStageEl.style.setProperty('--map-w', String(currentMap.width));
    canvasStageEl.style.setProperty('--map-h', String(currentMap.height));
    handleViewportResize();
  }

  if (pendingMouseClient) {
    if (!cachedCanvasRect) refreshCanvasRect();
    const pos = clientToWorld(pendingMouseClient.x, pendingMouseClient.y);
    pendingMouseClient = null;
    engine.setHoverPosition(pos);
  }

  engine.update(realDt);
  const state = engine.getState();

  if (prevPhase === 'hero_select' && state.phase !== 'hero_select') {
    handleViewportResize();
  }
  prevPhase = state.phase;

  // Keep camera springs updated in real time (screen shake remains disabled globally)
  camera.update(realDt);
  if (state.phase === 'playing' && state.activeOverlay === 'none') {
    const scaledDt = Math.min(realDt, 0.05) * state.speed;
    anim.update(state, scaledDt);
    vfx.update(scaledDt);
  }

  if (state.phase !== 'hero_select') {
    if (renderMode === '3d' && threeRenderer) {
      threeRenderer.render(state, realDt);
      fpsTimer += realDt;
      if (fpsTimer >= 0.45) {
        fpsTimer = 0;
        ui.updateFpsBadge(threeRenderer.getFps());
      }
    } else {
      renderer.render(state);
    }
  }
  ui.sync(state);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
