import './style.css';
import { AssetManager } from './assets/AssetManager';
import { SoundManager } from './audio/SoundManager';
import { MAP_CONFIG } from './config';
import { GameEngine } from './core/GameEngine';
import { AnimationController } from './renderer/AnimationController';
import { Camera } from './renderer/Camera';
import { CanvasRenderer } from './renderer/CanvasRenderer';
import { VFXSystem } from './renderer/VFXSystem';
import { UIController } from './ui/UIController';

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
      anim.onMeleeAttack(ev.attackerId, ev.attackerPos, ev.targetPos);
      vfx.addSlashArc(ev.attackerPos, ev.targetPos, ev.color, ev.isHero);
      break;
    case 'enemy_hit':
      anim.onEnemyHit(ev.enemyId, ev.enemyPos, ev.fromPos, ev.isCrit);
      vfx.addHitSparks(ev.enemyPos, ev.color, ev.isCrit);
      break;
    case 'enemy_killed':
      vfx.addBattleMark(ev.position, ev.color, ev.isBoss);
      break;
    case 'explosion':
      vfx.addExplosionJuice(ev.position, ev.radius, ev.isMeteor);
      break;
    case 'camera_impulse':
      camera.addShake(ev.intensity, ev.zoomPulse, ev.focusPos);
      break;
  }
});

const ui = new UIController(appRoot, engine, sound);
const canvas = ui.getCanvas();
const renderer = new CanvasRenderer(
  canvas,
  engine.getPathSystem(),
  assets,
  camera,
  anim,
  vfx,
);

// Unlock Web Audio cleanly on first user interaction
const unlockAudio = () => sound.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

// Sync UI immediately on state events
engine.subscribe((state) => {
  ui.sync(state);
});

// Canvas pointer events
canvas.addEventListener('mousemove', (e) => {
  const pos = CanvasRenderer.screenToWorld(
    canvas,
    e.clientX,
    e.clientY,
    MAP_CONFIG.width,
    MAP_CONFIG.height,
  );
  engine.setHoverPosition(pos);
});

canvas.addEventListener('mouseleave', () => {
  engine.setHoverPosition(null);
});

canvas.addEventListener('click', (e) => {
  sound.unlock();
  const pos = CanvasRenderer.screenToWorld(
    canvas,
    e.clientX,
    e.clientY,
    MAP_CONFIG.width,
    MAP_CONFIG.height,
  );
  engine.handleMapClick(pos, 'left');
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  sound.unlock();
  const pos = CanvasRenderer.screenToWorld(
    canvas,
    e.clientX,
    e.clientY,
    MAP_CONFIG.width,
    MAP_CONFIG.height,
  );
  engine.handleMapClick(pos, 'right');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.key === ' ') {
    e.preventDefault();
    engine.togglePause();
  } else if (e.key === 'Escape') {
    engine.clearSelection();
  } else if (e.key === '1') {
    engine.toggleHeroSelection();
  } else if (e.key === '2') {
    engine.activateHeroSkill(1);
  } else if (e.key === '3') {
    engine.activateHeroSkill(2);
  } else if (e.key === '4') {
    engine.activateHeroSkill(3);
  } else if (e.key.toLowerCase() === 'q') {
    engine.activateQuickSlot(0);
  } else if (e.key.toLowerCase() === 'w') {
    engine.activateQuickSlot(1);
  } else if (e.key.toLowerCase() === 'e') {
    engine.activateQuickSlot(2);
  } else if (e.key.toLowerCase() === 'r') {
    engine.activateReinforcement();
  } else if (e.key.toLowerCase() === 'i') {
    engine.openOverlay('inventory');
  } else if (e.key.toLowerCase() === 'b') {
    engine.openOverlay('shop');
  } else if (e.key.toLowerCase() === 'm') {
    sound.toggleMute();
    ui.sync(engine.getState(), true);
  }
});

// Main 60fps loop: simulation (with hit-stop) + real-time Camera/Anim/VFX + 2.5D Y-Sorted Render
let lastTime = performance.now();
function loop(now: number): void {
  const realDt = (now - lastTime) / 1000;
  lastTime = now;

  engine.update(realDt);
  const state = engine.getState();

  // Camera springs always tick in real time (even during Hit-Stop!) for razor-sharp impact feel
  camera.update(realDt);
  if (state.phase === 'playing' && state.activeOverlay === 'none') {
    const scaledDt = Math.min(realDt, 0.05) * state.speed;
    anim.update(state, scaledDt);
    vfx.update(scaledDt);
  }

  renderer.render(state);
  ui.sync(state);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
