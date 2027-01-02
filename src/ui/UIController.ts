import type { SoundManager } from '../audio/SoundManager';
import {
  BASE_EQUIPMENT_LIST,
  CONSUMABLE_LIST,
  CONSUMABLE_MAP,
  ENEMY_MAP,
  EQUIPMENT_FAMILY_META,
  EQUIPMENT_MAP,
  FUSION_EQUIPMENT_LIST,
  HERO_LIST,
  HERO_MAP,
  MAP_BY_ID,
  MAP_CONFIG,
  MAP_LIST,
  ROGUELITE_CARDS,
  SHOP_CONFIG,
  TOWER_CONFIGS,
  TOWER_LIST,
  WAVE_SCALING_CONFIG,
  getHeroSkillUnlockLevel,
  getTowerStats,
  isHeroSkillUnlocked,
} from '../config';
import {
  AFFINITY_TABLE,
  ARMOR_TYPE_META,
  ARMOR_TYPE_ORDER,
  ATTACK_STYLE_META,
  ATTACK_STYLE_ORDER,
  getArmorTypeMatchups,
  getAttackStyleMatchups,
} from '../core/CombatSystem';
import type { GameEngine } from '../core/GameEngine';
import {
  type HallOfFameEntry,
  fetchHallOfFame,
  getSavedNickname,
  submitHallOfFameScore,
} from '../core/HallOfFameService';
import {
  DEFAULT_STARTING_DIAMONDS,
  MASTER_DIAMONDS,
  MASTER_PLAYER_ID,
  type PlayerProfile,
  fetchAllPlayers,
  getCurrentPlayerId,
  loadOrCreatePlayer,
  normalizePlayerId,
  readLocalPlayers,
} from '../core/PlayerProfileService';
import type {
  ArmorType,
  AttackStyle,
  ConsumableId,
  EquipmentFamilyId,
  EquipmentId,
  EquipmentSlotIndex,
  GameState,
  HeroId,
  HeroSkillSlot,
  TowerBaseType,
  TowerSpecializationId,
} from '../types';

import { AlchemistRigRenderer } from '../renderer/AlchemistRigRenderer';
import { GokuRigRenderer } from '../renderer/GokuRigRenderer';
import { HorusRigRenderer } from '../renderer/HorusRigRenderer';
import { WarlockRigRenderer } from '../renderer/WarlockRigRenderer';
import { renderConsumableIcon, renderEquipmentIcon } from './EquipmentIcons';

declare const __LAST_UPDATED__: string;

const EQUIPMENT_LV2_DESCRIPTIONS: Partial<Record<EquipmentId, string>> = {
  // attack
  berserker_axe: '영웅 공격 속도 +40.5%.',
  assassin_dagger: '영웅 치명타 확률 +40.5% (2배 피해).',
  titan_gauntlet: '영웅 공격력 +60.75%.',
  shadow_step_charm: '3회 기본 공격마다 방어력을 무시하는 일섬 추가 타격(공격력의 1.01배 고정 피해).',
  // defense
  eclipse_cuirass: '영웅 초당 체력 재생 +81.',
  iron_resolve_plate: '영웅 물리 방어력 +40.5%.',
  runic_mantle: '영웅 마법 저항력 +47.25%.',
  guardian_cuirass: '영웅 최대 체력 +81%.',
  // arcane
  sapphire_chalice: '영웅 최대 마나 +243.',
  mana_font_ring: '영웅 마나 재생 +16.2/s.',
  celestial_mana_stone: '영웅 스킬 피해량 +47.25%.',
  archmage_orb: '영웅 스킬 쿨타임 33.75% 감소, 스킬 마나 소모량 33.75% 감소.',
  // vitality
  soul_reaper_relic: '3회 기본 공격마다 체력 +61 회복 + 반경 115 광역 영혼 파동(공격력의 1.15배 마법 피해).',
  parasitic_carapace: '피격 적에게 \'포자\' 감염. 감염 적 사망 시 주변 2명 전이 + 영웅 최대 체력 5.4% 회복.',
  vampiric_fang: '공격 피해의 37.8%만큼 생명력 흡수.',
  // elemental
  thunder_armor: '피격 시 공격자에게 영웅 공격력의 37.8% 마법 반격 피해 + 2초간 이동속도 25% 둔화.',
  inferno_cloak: '전투 중 반경 120 내 모든 지상 적에게 초당 영웅 최대 체력의 6.75% 지속 마법 화염 피해.',
  earthshaker_gauntlet: '3회 기본 공격마다 반경 100 내 지상 적에게 1.82배 물리 대지 충격파 + 0.7초 기절.',
  vital_bloom_heart: '액티브 스킬 피해 +33.75%·범위 +27%·지속시간 +33.75% 강화. 스킬 사용 시 체력 20.25%·마나 13.5% 회복 + 시전 위치 반경 180 내 적 마법 저항 4초간 35% 감소.',
  // precision
  winged_boots: '영웅 이동 속도 +60.75%.',
  eagle_eye_sight: '4회 기본 공격마다 2.01배 약점 치명타 피해 + 2초간 적 이동속도 35% 둔화.',
  wanderer_compass: '모든 적의 공격을 33.75% 확률로 회피합니다.',
  // utility
  sage_tome: '모든 아군 타워 사거리 +16.2%.',
  mana_siphon_crystal: '모든 타워의 공격 속도 +16.2% 상승.',
  legendary_war_manual: '모든 타워의 공격력 +20.25% 상승.',
  // dominion
  repulsion_gauntlet: '반경 260 내 적 처치 시 획득 골드 +27% 증가.',
  adaptive_carapace: '영웅 경험치 획득량 +47.25% 증가.',
};

function getEquipmentDisplayDescription(eq: { id: EquipmentId; description: string; isMythic?: boolean }, level: number): string {
  if (!eq.isMythic && level >= 2) {
    return EQUIPMENT_LV2_DESCRIPTIONS[eq.id] ?? eq.description;
  }
  return eq.description;
}

export class UIController {
  private readonly engine: GameEngine;
  private readonly sound: SoundManager;
  private readonly root: HTMLElement;
  private canvasEl!: HTMLCanvasElement;
  private canvas3dEl!: HTMLCanvasElement;
  private canvasHudEl!: HTMLCanvasElement;
  private mapStatusHudEl!: HTMLElement;
  private radialLayerEl!: HTMLElement;
  private bottomHudEl!: HTMLElement;
  private sidePanelEl!: HTMLElement;
  private heroModalEl!: HTMLElement;
  private overlayModalEl!: HTMLElement;
  private rewardModalEl!: HTMLElement;
  private gameOverModalEl!: HTMLElement;
  private quitConfirmModalEl!: HTMLElement;

  private renderMode: '2d' | '3d' = '2d';
  private fpsReadout = 60;
  private onToggleRenderMode: (() => void) | null = null;
  private worldToScreenProjector:
    | ((wx: number, wy: number) => { pctX: number; pctY: number })
    | null = null;

  private lastUiSignature = '';
  private lastRadialSignature = '';
  private hoveredRadialKey: string | null = null;
  private openInfoKey: string | null = null;
  private hallOfFame: HallOfFameEntry[] = [];
  private hallOfFameLoaded = false;
  private scoreSubmitted = false;
  private scoreSubmitting = false;
  private scoreAutoSubmitStarted = false;
  private scoreSubmitMessage: string | null = null;
  private nicknameDraft = getSavedNickname();
  private playersCache: Record<string, PlayerProfile> = readLocalPlayers();
  private idPromptOpen = false;
  private idPromptSubmitting = false;
  private idPromptAutoStart = true;
  private idDraft = getCurrentPlayerId() ?? '';
  private idPromptError: string | null = null;
  private quitConfirmOpen = false;
  private pausedByQuitConfirm = false;
  private shopTab: 'consumables' | 'equipment' | 'fusion' | 'tower_cards' = 'consumables';
  private shopFamilyFilter: 'all' | EquipmentFamilyId = 'all';
  private stageAdvanceTimer: number | null = null;
  private readonly warlockRig = new WarlockRigRenderer();
  private readonly alchemistRig = new AlchemistRigRenderer();
  private readonly horusRig = new HorusRigRenderer();
  private readonly gokuRig = new GokuRigRenderer();
  private heroPreviewRafId: number | null = null;
  private rewardAutoSelectEnabled = (() => {
    try {
      return localStorage.getItem('cd_reward_auto_select') === 'true';
    } catch {
      return false;
    }
  })();
  private rewardAutoSelectTimer: number | null = null;
  private rewardAutoSelectInterval: number | null = null;
  private rewardAutoSelectDeadline = 0;
  private lastRewardModalKey = '';

  constructor(root: HTMLElement, engine: GameEngine, sound: SoundManager) {
    this.root = root;
    this.engine = engine;
    this.sound = sound;
    this.buildShell();
    void this.refreshHallOfFame();
    void this.refreshPlayersCache();
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvasEl;
  }

  getCanvas3D(): HTMLCanvasElement {
    return this.canvas3dEl;
  }

  getCanvasHud(): HTMLCanvasElement {
    return this.canvasHudEl;
  }

  setOnToggleRenderMode(cb: () => void): void {
    this.onToggleRenderMode = cb;
  }

  setWorldToScreenProjector(
    fn: ((wx: number, wy: number) => { pctX: number; pctY: number }) | null,
  ): void {
    this.worldToScreenProjector = fn;
  }

  setRenderMode(mode: '2d' | '3d', fps?: number): void {
    this.renderMode = mode;
    if (typeof fps === 'number' && Number.isFinite(fps)) {
      this.fpsReadout = Math.max(0, Math.round(fps));
    }
    this.lastUiSignature = '';
    this.lastRadialSignature = '';
    this.sync(this.engine.getState(), true);
  }

  updateFpsBadge(fps: number): void {
    const rounded = Math.max(0, Math.round(fps));
    if (rounded === this.fpsReadout) return;
    this.fpsReadout = rounded;
    const tag = this.mapStatusHudEl.querySelector<HTMLElement>('.hud-fps-tag');
    if (tag) {
      tag.textContent = String(rounded);
    }
  }

  private formatCompactDiamonds(n: number): string {
    if (n >= 100_000_000) return '999M+';
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
  }

  private renderAttackStyleChip(style: AttackStyle, compact = false): string {
    const meta = ATTACK_STYLE_META[style];
    const { strong, weak } = getAttackStyleMatchups(style);
    const strongTip = strong
      .map((s) => `${ARMOR_TYPE_META[s.armor].label} ${Math.round(s.mult * 100)}%`)
      .join(', ');
    const weakTip = weak
      .map((w) => `${ARMOR_TYPE_META[w.armor].label} ${w.mult === 0 ? '면역' : `${Math.round(w.mult * 100)}%`}`)
      .join(', ');
    const tip = `[${meta.label}] ${meta.desc} | 강점: ${strongTip || '-'} | 약점: ${weakTip || '-'}`;
    return `<span class="type-chip${compact ? ' compact' : ''}" style="border-color:${meta.color}99;color:${meta.color}" title="${this.escapeHtml(tip)}">${meta.icon} ${meta.label}</span>`;
  }

  private renderArmorTypeChip(armor: ArmorType): string {
    const meta = ARMOR_TYPE_META[armor];
    const { weakTo, resists } = getArmorTypeMatchups(armor);
    const weakTip = weakTo
      .map((w) => `${ATTACK_STYLE_META[w.style].label} ${Math.round(w.mult * 100)}%`)
      .join(', ');
    const resistTip = resists
      .map((r) => `${ATTACK_STYLE_META[r.style].label} ${r.mult === 0 ? '면역' : `${Math.round(r.mult * 100)}%`}`)
      .join(', ');
    const tip = `[${meta.label}] ${meta.desc} | 취약: ${weakTip || '-'} | 저항: ${resistTip || '-'}`;
    return `<span class="type-chip" style="border-color:${meta.color}99;color:${meta.color}" title="${this.escapeHtml(tip)}">${meta.icon} ${meta.label}</span>`;
  }

  private renderAttackMatchupStrip(style: AttackStyle): string {
    const { strong, weak } = getAttackStyleMatchups(style);
    const strongHtml = strong
      .map((s) => {
        const am = ARMOR_TYPE_META[s.armor];
        return `<span class="affinity-tag-item strong">${am.icon}${am.label} ${Math.round(s.mult * 100)}%</span>`;
      })
      .join(' ');
    const weakHtml = weak
      .map((w) => {
        const am = ARMOR_TYPE_META[w.armor];
        const label = w.mult === 0 ? '면역' : `${Math.round(w.mult * 100)}%`;
        return `<span class="affinity-tag-item ${w.mult === 0 ? 'immune' : 'weak'}">${am.icon}${am.label} ${label}</span>`;
      })
      .join(' ');
    return `
      <div class="affinity-strip">
        ${strongHtml ? `<div class="affinity-strip-row"><span class="affinity-strip-label strong">강점</span>${strongHtml}</div>` : ''}
        ${weakHtml ? `<div class="affinity-strip-row"><span class="affinity-strip-label weak">약점</span>${weakHtml}</div>` : ''}
      </div>
    `;
  }

  private renderArmorMatchupStrip(armor: ArmorType): string {
    const { weakTo, resists } = getArmorTypeMatchups(armor);
    const weakHtml = weakTo
      .map((w) => {
        const sm = ATTACK_STYLE_META[w.style];
        return `<span class="affinity-tag-item weak">${sm.icon}${sm.label} ${Math.round(w.mult * 100)}%</span>`;
      })
      .join(' ');
    const resistHtml = resists
      .map((r) => {
        const sm = ATTACK_STYLE_META[r.style];
        const label = r.mult === 0 ? '면역' : `${Math.round(r.mult * 100)}%`;
        return `<span class="affinity-tag-item ${r.mult === 0 ? 'immune' : 'strong'}">${sm.icon}${sm.label} ${label}</span>`;
      })
      .join(' ');
    return `
      <div class="affinity-strip">
        ${weakHtml ? `<div class="affinity-strip-row"><span class="affinity-strip-label weak">취약</span>${weakHtml}</div>` : ''}
        ${resistHtml ? `<div class="affinity-strip-row"><span class="affinity-strip-label strong">저항</span>${resistHtml}</div>` : ''}
      </div>
    `;
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="main-layout">
        <div class="canvas-column">
          <div class="canvas-wrapper">
            <div class="canvas-stage">
              <canvas id="game-canvas" width="${MAP_CONFIG.width}" height="${MAP_CONFIG.height}"></canvas>
              <canvas id="game-canvas-3d" class="hidden" width="${MAP_CONFIG.width}" height="${MAP_CONFIG.height}"></canvas>
              <canvas id="game-canvas-hud" class="hidden" width="${MAP_CONFIG.width}" height="${MAP_CONFIG.height}"></canvas>
              <div class="map-status-hud" id="map-status-hud"></div>
              <div class="radial-menu-layer" id="radial-menu-layer"></div>
            </div>
          </div>
        </div>
        <aside class="right-dock">
          <div class="bottom-hud" id="bottom-hud"></div>
          <div class="side-panel" id="side-panel"></div>
        </aside>
      </div>
      <div class="modal-backdrop" id="hero-modal"></div>
      <div class="modal-backdrop hidden" id="overlay-modal"></div>
      <div class="modal-backdrop hidden" id="reward-modal"></div>
      <div class="modal-backdrop hidden" id="gameover-modal"></div>
      <div class="modal-backdrop hidden" id="quit-confirm-modal"></div>
    `;

    this.canvasEl = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    this.canvas3dEl = this.root.querySelector('#game-canvas-3d') as HTMLCanvasElement;
    this.canvasHudEl = this.root.querySelector('#game-canvas-hud') as HTMLCanvasElement;
    this.mapStatusHudEl = this.root.querySelector('#map-status-hud') as HTMLElement;
    this.radialLayerEl = this.root.querySelector('#radial-menu-layer') as HTMLElement;
    this.bottomHudEl = this.root.querySelector('#bottom-hud') as HTMLElement;
    this.sidePanelEl = this.root.querySelector('#side-panel') as HTMLElement;
    this.heroModalEl = this.root.querySelector('#hero-modal') as HTMLElement;
    this.overlayModalEl = this.root.querySelector('#overlay-modal') as HTMLElement;
    this.rewardModalEl = this.root.querySelector('#reward-modal') as HTMLElement;
    this.gameOverModalEl = this.root.querySelector('#gameover-modal') as HTMLElement;
    this.quitConfirmModalEl = this.root.querySelector('#quit-confirm-modal') as HTMLElement;

    this.mapStatusHudEl.addEventListener('click', (e) => {
      const renderBtn = (e.target as HTMLElement).closest<HTMLElement>(
        '[data-action="toggle-render-mode"]',
      );
      if (renderBtn) {
        e.stopPropagation();
        this.onToggleRenderMode?.();
        return;
      }
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="request-quit"]');
      if (!btn) return;
      e.stopPropagation();
      this.openQuitConfirm();
    });

    this.quitConfirmModalEl.addEventListener('click', (e) => {
      if (e.target === this.quitConfirmModalEl) {
        this.closeQuitConfirm(false);
        return;
      }
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'cancel-quit') {
        this.closeQuitConfirm(false);
      } else if (btn.dataset.action === 'confirm-quit') {
        this.closeQuitConfirm(true);
      }
    });

    // On-map Kingdom Rush Radial Menu clicks & hover previews
    this.radialLayerEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      this.hoveredRadialKey = null;
      if (action === 'build') {
        this.engine.buildTower(target.dataset.nodeId!, target.dataset.type as TowerBaseType);
      } else if (action === 'upgrade') {
        this.engine.upgradeTower(target.dataset.towerId!);
      } else if (action === 'evolve') {
        this.engine.evolveTower(
          target.dataset.towerId!,
          target.dataset.specId as TowerSpecializationId,
        );
      } else if (action === 'overclock') {
        this.engine.overclockTower(target.dataset.towerId!);
      } else if (action === 'rally') {
        this.engine.enterRallyMode(target.dataset.towerId!);
      } else if (action === 'sell') {
        this.engine.sellTower(target.dataset.towerId!);
      }
    });

    this.radialLayerEl.addEventListener('mouseover', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-hover-key]');
      const key = btn?.dataset.hoverKey ?? null;
      if (key !== this.hoveredRadialKey) {
        this.hoveredRadialKey = key;
        this.renderSidePanel(this.engine.getState());
      }
    });

    this.radialLayerEl.addEventListener('mouseleave', () => {
      if (this.hoveredRadialKey !== null) {
        this.hoveredRadialKey = null;
        this.renderSidePanel(this.engine.getState());
      }
    });

    // Bottom HUD clicks (Hero portrait, equipment slots, quickslots Q/W/E, inventory/shop, info toggles)
    this.bottomHudEl.addEventListener('click', (e) => {
      const toggleBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-info"]');
      if (toggleBtn) {
        e.stopPropagation();
        const key = toggleBtn.dataset.infoKey ?? null;
        this.openInfoKey = this.openInfoKey === key ? null : key;
        this.sync(this.engine.getState(), true);
        return;
      }
      const closeBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="close-info"]');
      if (closeBtn) {
        e.stopPropagation();
        this.openInfoKey = null;
        this.sync(this.engine.getState(), true);
        return;
      }
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'select-hero') {
        this.engine.toggleHeroSelection();
      } else if (action === 'cast-hero-skill') {
        this.engine.activateHeroSkill(Number(target.dataset.skillSlot) as HeroSkillSlot);
      } else if (action === 'use-quickslot') {
        const idx = Number(target.dataset.slot) as 0 | 1 | 2;
        const slot = this.engine.getState().inventory.quickSlots[idx];
        if (!slot.itemId || slot.charges <= 0) {
          this.engine.openOverlay('inventory');
        } else {
          this.engine.activateQuickSlot(idx);
        }
      } else if (action === 'open-inventory') {
        this.openInfoKey = null;
        this.engine.openOverlay('inventory');
      } else if (action === 'open-shop') {
        this.openInfoKey = null;
        this.engine.openOverlay('shop');
      }
    });

    this.bottomHudEl.addEventListener('contextmenu', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action="cast-hero-skill"]');
      if (!target) return;
      e.preventDefault();
      this.engine.toggleHeroSkillAutoCast(Number(target.dataset.skillSlot) as HeroSkillSlot);
    });

    // Side panel clicks
    this.sidePanelEl.addEventListener('click', (e) => {
      const toggleBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-info"]');
      if (toggleBtn) {
        e.stopPropagation();
        const key = toggleBtn.dataset.infoKey ?? null;
        this.openInfoKey = this.openInfoKey === key ? null : key;
        this.sync(this.engine.getState(), true);
        return;
      }
      const closeBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="close-info"]');
      if (closeBtn) {
        e.stopPropagation();
        this.openInfoKey = null;
        this.sync(this.engine.getState(), true);
        return;
      }
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'build') {
        this.engine.buildTower(target.dataset.nodeId!, target.dataset.type as TowerBaseType);
      } else if (action === 'upgrade') {
        this.engine.upgradeTower(target.dataset.towerId!);
      } else if (action === 'evolve') {
        this.engine.evolveTower(
          target.dataset.towerId!,
          target.dataset.specId as TowerSpecializationId,
        );
      } else if (action === 'overclock') {
        this.engine.overclockTower(target.dataset.towerId!);
      } else if (action === 'rally') {
        this.engine.enterRallyMode(target.dataset.towerId!);
      } else if (action === 'sell') {
        this.engine.sellTower(target.dataset.towerId!);
      } else if (action === 'select-hero') {
        this.engine.toggleHeroSelection();
      } else if (action === 'cast-hero-skill') {
        this.engine.activateHeroSkill(Number(target.dataset.skillSlot) as HeroSkillSlot);
      } else if (action === 'clear-selection') {
        this.engine.clearSelection();
      } else if (action === 'open-affinity') {
        this.engine.openOverlay('affinity');
      }
    });

    // Hero & Map select modal clicks
    this.heroModalEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-action="cancel-id-prompt"]') ||
          (e.target as HTMLElement).classList.contains('id-prompt-backdrop')) {
        if (!this.idPromptSubmitting) {
          this.idPromptOpen = false;
          this.idPromptError = null;
          this.sync(this.engine.getState(), true);
        }
        return;
      }
      if ((e.target as HTMLElement).closest('[data-action="toggle-render-mode"]')) {
        this.onToggleRenderMode?.();
        return;
      }
      if ((e.target as HTMLElement).closest('[data-action="open-affinity"]')) {
        this.engine.openOverlay('affinity');
        return;
      }
      const openIdBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="open-id-prompt"]');
      if (openIdBtn) {
        const state = this.engine.getState();
        this.idDraft = state.playerId ?? getCurrentPlayerId() ?? this.idDraft ?? '';
        this.idPromptError = null;
        this.idPromptAutoStart = false;
        this.idPromptOpen = true;
        this.sync(state, true);
        setTimeout(() => {
          const input = this.heroModalEl.querySelector<HTMLInputElement>('#player-id-input');
          input?.focus();
          input?.select();
        }, 0);
        return;
      }
      const heroCard = (e.target as HTMLElement).closest<HTMLElement>('[data-hero-id]');
      if (heroCard) {
        this.engine.selectHeroForLobby(heroCard.dataset.heroId as HeroId);
        return;
      }
      const mapCard = (e.target as HTMLElement).closest<HTMLElement>('[data-map-id]');
      if (mapCard) {
        this.engine.selectMapForLobby(mapCard.dataset.mapId!);
        return;
      }
      const startBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="start-game"]');
      if (startBtn) {
        const state = this.engine.getState();
        this.idDraft = state.playerId ?? getCurrentPlayerId() ?? this.idDraft ?? '';
        this.idPromptError = null;
        this.idPromptAutoStart = true;
        this.idPromptOpen = true;
        this.sync(state, true);
        setTimeout(() => {
          const input = this.heroModalEl.querySelector<HTMLInputElement>('#player-id-input');
          input?.focus();
          input?.select();
        }, 0);
      }
    });

    this.heroModalEl.addEventListener('input', (e) => {
      const target = e.target as HTMLElement;
      if (target.id !== 'player-id-input') return;
      this.idDraft = (target as HTMLInputElement).value;
      this.idPromptError = null;
      const previewEl = this.heroModalEl.querySelector<HTMLElement>('#player-id-preview');
      if (previewEl) {
        previewEl.textContent = this.getIdPreviewText(this.idDraft);
      }
      const errEl = this.heroModalEl.querySelector<HTMLElement>('.id-prompt-error');
      if (errEl) {
        errEl.textContent = '';
      }
    });

    this.heroModalEl.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement;
      if (target.id !== 'endless-mode-checkbox') return;
      this.engine.setGameMode(target.checked ? 'endless' : 'stage');
    });

    this.heroModalEl.addEventListener('submit', (e) => {
      const form = (e.target as HTMLElement).closest('.id-prompt-form');
      if (!form) return;
      e.preventDefault();
      void this.handleIdPromptSubmit();
    });

    // Inventory & Shop overlay clicks
    this.overlayModalEl.addEventListener('click', (e) => {
      if (e.target === this.overlayModalEl) {
        this.engine.openOverlay('none');
        return;
      }
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'close-overlay') {
        this.engine.openOverlay('none');
      } else if (action === 'switch-overlay') {
        this.engine.openOverlay(target.dataset.overlay as 'inventory' | 'shop' | 'affinity');
      } else if (action === 'shop-tab') {
        const tab = target.dataset.tab;
        if (
          tab === 'consumables' ||
          tab === 'equipment' ||
          tab === 'fusion' ||
          tab === 'tower_cards'
        ) {
          this.shopTab = tab;
          this.sync(this.engine.getState(), true);
        }
      } else if (action === 'shop-family') {
        this.shopFamilyFilter = (target.dataset.family as 'all' | EquipmentFamilyId) ?? 'all';
        this.sync(this.engine.getState(), true);
      } else if (action === 'equip-consumable') {
        this.engine.equipConsumableToQuickSlot(
          target.dataset.itemId as ConsumableId,
          Number(target.dataset.slot) as 0 | 1 | 2,
        );
      } else if (action === 'unequip-quickslot') {
        this.engine.unequipQuickSlot(Number(target.dataset.slot) as 0 | 1 | 2);
      } else if (action === 'equip-gear') {
        this.engine.equipEquipmentFromStash(Number(target.dataset.stashIndex));
      } else if (action === 'unequip-gear') {
        this.engine.unequipEquipmentSlot(Number(target.dataset.slot) as EquipmentSlotIndex);
      } else if (action === 'sell-stash-equip') {
        this.engine.sellEquipmentFromStash(Number(target.dataset.stashIndex));
      } else if (action === 'sell-equipped-equip') {
        this.engine.sellEquippedEquipment(Number(target.dataset.slot) as EquipmentSlotIndex);
      } else if (action === 'sell-consumable') {
        this.engine.sellConsumable(target.dataset.itemId as ConsumableId);
      } else if (action === 'sell-equip-id') {
        this.engine.sellEquipmentById(target.dataset.itemId as EquipmentId);
      } else if (action === 'equip-equip-id') {
        this.engine.equipEquipmentById(target.dataset.itemId as EquipmentId);
      } else if (action === 'unequip-equip-id') {
        this.engine.unequipEquipmentById(target.dataset.itemId as EquipmentId);
      } else if (action === 'buy-consumable') {
        this.engine.buyConsumable(target.dataset.itemId as ConsumableId);
      } else if (action === 'buy-equip-box') {
        this.engine.buyRandomEquipmentBox();
      } else if (action === 'buy-equip') {
        this.engine.buyEquipment(target.dataset.itemId as EquipmentId);
      } else if (action === 'fuse-family') {
        this.engine.fuseEquipmentFamily(
          (target.dataset.familyId || target.dataset.family) as EquipmentFamilyId,
        );
      }
    });

    // 5-Wave Roguelite Reward modal clicks & auto-select checkbox
    this.rewardModalEl.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-reward-card-id]');
      if (!card) return;
      this.clearRewardAutoSelectTimer();
      this.engine.selectRewardCard(card.dataset.rewardCardId!);
    });

    this.rewardModalEl.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement;
      if (target?.id !== 'reward-auto-select-checkbox') return;
      this.rewardAutoSelectEnabled = target.checked;
      try {
        localStorage.setItem('cd_reward_auto_select', String(this.rewardAutoSelectEnabled));
      } catch {
        // Ignore storage errors
      }
      if (this.rewardAutoSelectEnabled) {
        this.startRewardAutoSelectTimer();
      } else {
        this.clearRewardAutoSelectTimer();
      }
    });

    // Game Over modal clicks & score submission
    this.gameOverModalEl.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (input && input.id === 'hall-nickname-input') {
        this.nicknameDraft = input.value;
      }
    });

    this.gameOverModalEl.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.handleScoreSubmit();
    });

    this.gameOverModalEl.addEventListener('focusin', () => {
      this.clearStageAdvanceTimer();
    });

    this.gameOverModalEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      this.clearStageAdvanceTimer();
      if (target.dataset.action === 'restart') {
        this.engine.startGame();
      } else if (target.dataset.action === 'next-stage') {
        this.engine.advanceToNextStage();
      } else if (target.dataset.action === 'change-hero') {
        this.engine.returnToHeroSelect();
        void this.refreshHallOfFame();
      }
    });
  }

  private clearStageAdvanceTimer(): void {
    if (this.stageAdvanceTimer !== null) {
      window.clearTimeout(this.stageAdvanceTimer);
      this.stageAdvanceTimer = null;
    }
  }

  private async refreshHallOfFame(): Promise<void> {
    this.hallOfFame = await fetchHallOfFame();
    this.hallOfFameLoaded = true;
    this.sync(this.engine.getState(), true);
  }

  private async refreshPlayersCache(): Promise<void> {
    this.playersCache = await fetchAllPlayers();
    const state = this.engine.getState();
    if (state.playerId && this.playersCache[state.playerId]) {
      this.engine.applyPlayerProfile(this.playersCache[state.playerId]);
    } else {
      this.sync(state, true);
    }
  }

  private getIdPreviewText(rawId: string): string {
    const cleanId = normalizePlayerId(rawId);
    if (!cleanId) return 'ID를 입력하면 저장된 스테이지와 다이아몬드, 최고 점수를 불러옵니다.';
    if (cleanId === MASTER_PLAYER_ID) {
      return `👑 마스터 ID (${MASTER_PLAYER_ID}) — 접속 시 💎 ${MASTER_DIAMONDS.toLocaleString()} 자동 부여!`;
    }
    const existing = this.playersCache[cleanId];
    if (existing) {
      return `📁 기존 기록 — STAGE ${existing.unlockedStage} · 💎 ${existing.diamonds.toLocaleString()} · 최고 점수 ${existing.highScore.toLocaleString()}점`;
    }
    return `✨ 신규 ID — STAGE 1 · 기본 💎 ${DEFAULT_STARTING_DIAMONDS} 지급 (아이디별 영구 저장)`;
  }

  private async handleIdPromptSubmit(): Promise<void> {
    if (this.idPromptSubmitting) return;
    const input = this.heroModalEl.querySelector<HTMLInputElement>('#player-id-input');
    const cleanId = normalizePlayerId(input?.value ?? this.idDraft);
    if (!cleanId) {
      this.idPromptError = 'ID를 입력해주세요 (최대 20자).';
      this.sync(this.engine.getState(), true);
      setTimeout(() => {
        this.heroModalEl.querySelector<HTMLInputElement>('#player-id-input')?.focus();
      }, 0);
      return;
    }

    this.idDraft = cleanId;
    this.idPromptSubmitting = true;
    this.idPromptError = null;
    this.sync(this.engine.getState(), true);

    try {
      const profile = await loadOrCreatePlayer(cleanId);
      this.playersCache[profile.id] = profile;
      this.nicknameDraft = profile.id;
      this.engine.applyPlayerProfile(profile);
      this.idPromptOpen = false;
      this.idPromptSubmitting = false;
      if (this.idPromptAutoStart) {
        this.engine.startGame();
      } else {
        this.sync(this.engine.getState(), true);
      }
    } catch {
      this.idPromptSubmitting = false;
      this.idPromptError = 'ID 저장 중 오류가 발생했습니다. 다시 시도해주세요.';
      this.sync(this.engine.getState(), true);
    }
  }

  private async handleScoreSubmit(overrideNickname?: string): Promise<void> {
    if (this.scoreSubmitted || this.scoreSubmitting) return;
    const state = this.engine.getState();
    if (state.phase !== 'game_over') return;

    const inputEl = this.gameOverModalEl.querySelector<HTMLInputElement>('#hall-nickname-input');
    const rawName =
      overrideNickname ??
      state.playerId ??
      inputEl?.value ??
      this.nicknameDraft;
    const nickname = rawName.trim().slice(0, 16) || '무명 용사';
    this.nicknameDraft = nickname;
    this.scoreSubmitting = true;
    this.sync(state, true);

    const heroCfg = HERO_MAP[state.selectedHeroId];
    const result = await submitHallOfFameScore({
      nickname,
      score: state.score,
      wave: state.wave.currentWave,
      kills: state.totalKills,
      heroId: state.selectedHeroId,
      heroName: heroCfg ? heroCfg.name.split(' ')[0] : state.selectedHeroId,
      mapId: state.selectedMapId,
      victory: state.victory,
    });

    this.hallOfFame = result.scores;
    this.hallOfFameLoaded = true;
    this.scoreSubmitting = false;
    this.scoreSubmitted = true;
    this.scoreSubmitMessage = `✅ [${result.entry.nickname}] 명예의 전당 ${result.rank}위 자동 기록 완료!`;
    this.sync(this.engine.getState(), true);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  sync(state: GameState, force = false): void {
    const heroHpBucket = state.hero ? Math.round(state.hero.hp) : -1;
    const heroMaxHp = state.hero ? state.hero.maxHp : -1;
    const heroLevelSig = state.hero
      ? `${state.hero.level}:${state.hero.xp}:${Math.floor(state.hero.mp)}:${state.hero.maxMp}:${Math.ceil(state.hero.manaBoostTimer ?? 0)}`
      : '';
    const heroRespawnBucket = state.hero ? Math.ceil(state.hero.respawnTimer) : 0;
    const skillCdSig = state.hero
      ? `${Math.ceil(state.hero.skillCooldowns[0])}:${Math.ceil(state.hero.skillCooldowns[1])}:${Math.ceil(state.hero.skillCooldowns[2])}:${state.hero.autoCastSlots.map((v) => (v ? 1 : 0)).join('')}:${Math.ceil(state.hero.bladeDanceTimer)}:${Math.ceil(state.hero.damageReductionTimer)}:${Math.ceil(state.hero.berserkerTimer * 5)}:${Math.floor(state.hero.compassCharge / 10)}:${state.hero.tyrantStacks}:${state.hero.rewindUsedThisWave ? 1 : 0}:${state.hero.eclipseDarkForm ? 1 : 0}:${state.hero.adaptiveResistType ?? ''}:${state.hero.terrakBonusDamage}:${Math.round(state.hero.terrakBonusSkillPct * 100)}:${Math.ceil(state.hero.terrakWallTimer * 5)}`
      : '';
    const countdownBucket = `${Math.ceil(state.wave.lanes.north.countdown)}:${Math.ceil(state.wave.lanes.south.countdown)}`;
    const hornBucket = Math.ceil(state.modifiers.goldenHornTimer * 5); // 0.2s ticks
    const qsSig = state.inventory.quickSlots
      .map((s) => `${s.itemId}:${s.charges}:${Math.ceil(s.cooldownRemaining)}`)
      .join(',');
    const eqSig =
      state.inventory.equipmentSlots.join(',') +
      ':' +
      Object.entries(state.inventory.equipmentLevels)
        .map(([k, v]) => `${k}=${v}`)
        .join(',');
    const stashSig =
      Object.values(state.inventory.stashConsumables).join(',') +
      ';' +
      state.inventory.stashEquipment.join(',');

    const sig = [
      state.phase,
      state.activeOverlay,
      state.speed,
      this.sound.isMuted(),
      Math.round(this.sound.getVolume() * 100),
      state.gold,
      state.diamonds,
      state.playerId ?? '',
      state.gameMode,
      state.unlockedStage,
      state.lastClearDiamonds,
      state.sessionDiamondsEarned,
      state.sessionDiamondsSpent,
      this.shopTab,
      this.shopFamilyFilter,
      state.lives,
      state.totalKills,
      state.selectedHeroId,
      state.selectedMapId,
      state.wave.battleStarted,
      state.wave.currentWave,
      state.wave.inProgress,
      state.wave.warningActive,
      countdownBucket,
      hornBucket,
      state.enemies.length,
      state.towers.length,
      JSON.stringify(state.selection),
      (() => {
        if (state.selection.kind !== 'enemy') return '';
        const id = state.selection.enemyId;
        const e = state.enemies.find((en) => en.id === id && en.hp > 0);
        return e
          ? `${e.id}:${Math.round(e.hp)}:${e.statusEffects.map((s) => `${s.type}:${Math.ceil(s.remaining)}`).join(',')}`
          : '';
      })(),
      JSON.stringify(state.interactionMode),
      heroHpBucket,
      heroMaxHp,
      heroLevelSig,
      heroRespawnBucket,
      skillCdSig,
      qsSig,
      eqSig,
      stashSig,
      state.modifiers.appliedCards.length,
      state.lastShopNotice ?? '',
      state.pendingRewardCards.map((c) => c.id).join(','),
      state.towers.map((t) => `${t.id}:${t.tier}:${t.specializationId}:${t.overclockLevel}`).join(','),
      this.openInfoKey ?? '',
      this.renderMode,
    ].join('|');

    if (!force && sig === this.lastUiSignature) return;
    this.lastUiSignature = sig;

    this.renderMapStatusHud(state);
    this.renderRadialMenu(state);
    this.renderBottomHud(state);
    this.renderSidePanel(state);
    this.renderHeroModal(state);
    this.renderOverlayModal(state);
    this.renderRewardModal(state);
    this.renderGameOverModal(state);
  }

  private renderMapStatusHud(state: GameState): void {
    if (state.phase === 'hero_select') {
      this.mapStatusHudEl.innerHTML = '';
      return;
    }

    const nSec = Math.ceil(Math.max(0, state.wave.lanes.north.countdown));
    const sSec = Math.ceil(Math.max(0, state.wave.lanes.south.countdown));
    const waveSub = !state.wave.battleStarted
      ? '대기 중'
      : state.phase === 'paused' || state.activeOverlay !== 'none'
        ? '⏸ 일시정지'
        : `북 ${nSec}s · 남 ${sSec}s`;

    const hornBadge =
      state.modifiers.goldenHornTimer > 0
        ? `<div class="map-hud-buff">🎺 황금 나팔 ${state.modifiers.goldenHornTimer.toFixed(1)}s (2x)</div>`
        : '';
    const berserkBadge =
      state.hero && state.hero.isAlive && state.hero.berserkerTimer > 0
        ? `<div class="map-hud-buff">🩸 광전사의 비약 ${state.hero.berserkerTimer.toFixed(1)}s</div>`
        : '';
    const renderToggleHtml =
      this.renderMode === '3d'
        ? `<button class="map-hud-render-btn mode-3d" data-action="toggle-render-mode" title="2D 클래식 / 2.5D GPU 3D 모드 전환 (단축키 V)">✨ 3D <span class="hud-fps-tag">${this.fpsReadout}</span></button>`
        : `<button class="map-hud-render-btn mode-2d" data-action="toggle-render-mode" title="2D 클래식 / 2.5D GPU 3D 모드 전환 (단축키 V)">🖼️ 2D</button>`;

    this.mapStatusHudEl.innerHTML = `
      <div class="map-hud-plaque">
        <div class="map-hud-row">
          <span class="map-hud-item lives">${
            state.map.isCastleDefense
              ? `🏰 ${state.lives.toLocaleString()}/${state.maxLives.toLocaleString()}`
              : `❤️ ${state.lives}/${state.maxLives}`
          }</span>
          <span class="map-hud-item gold">💰 ${state.gold}</span>
          <span class="map-hud-item diamonds" title="보유 다이아몬드: ${state.diamonds.toLocaleString()} (아이템 상점 전용)">💎 ${this.formatCompactDiamonds(state.diamonds)}</span>
          <span class="map-hud-item kills">☠️ ${state.totalKills}</span>
          <span class="map-hud-sep"></span>
          <span class="map-hud-wave">${
            state.gameMode === 'endless'
              ? `💀 WAVE ${state.wave.currentWave} (무한)`
              : `💀 WAVE ${state.wave.currentWave} / ${WAVE_SCALING_CONFIG.maxWaves ?? 100}`
          }</span>
          <span class="map-hud-sub">${waveSub}</span>
          <span class="map-hud-sep"></span>
          ${renderToggleHtml}
          <button class="map-hud-quit-btn" data-action="request-quit" title="현재 전투를 종료하고 로비로 돌아갑니다">🚪 종료</button>
        </div>
      </div>
      ${hornBadge}
      ${berserkBadge}
    `;
  }

  private openQuitConfirm(): void {
    const state = this.engine.getState();
    if (state.phase === 'hero_select' || state.phase === 'game_over') return;
    if (state.phase === 'playing') {
      this.engine.togglePause();
      this.pausedByQuitConfirm = true;
    } else {
      this.pausedByQuitConfirm = false;
    }
    this.quitConfirmOpen = true;
    this.renderQuitConfirmModal();
  }

  private closeQuitConfirm(confirmed: boolean): void {
    this.quitConfirmOpen = false;
    const shouldResume = this.pausedByQuitConfirm;
    this.pausedByQuitConfirm = false;
    this.renderQuitConfirmModal();
    if (confirmed) {
      this.engine.returnToHeroSelect();
      void this.refreshHallOfFame();
    } else if (shouldResume && this.engine.getState().phase === 'paused') {
      this.engine.togglePause();
    }
  }

  private renderQuitConfirmModal(): void {
    if (!this.quitConfirmOpen) {
      this.quitConfirmModalEl.classList.add('hidden');
      this.quitConfirmModalEl.innerHTML = '';
      return;
    }
    this.quitConfirmModalEl.classList.remove('hidden');
    this.quitConfirmModalEl.innerHTML = `
      <div class="overlay-modal narrow quit-confirm-modal">
        <div class="modal-header">
          <h1>🚪 게임 종료 확인</h1>
          <p>현재 진행 중인 전투를 종료하고 영웅·맵 선택 화면으로 돌아가시겠습니까?</p>
        </div>
        <div class="quit-confirm-actions">
          <button class="btn" data-action="cancel-quit">계속하기</button>
          <button class="btn danger" data-action="confirm-quit">확인 (종료)</button>
        </div>
      </div>
    `;
  }

  private renderBottomHud(state: GameState): void {
    const hero = state.hero;
    const heroCfg = hero ? HERO_MAP[hero.configId] : null;
    const computed = this.engine.getHeroComputedStats();

    const heroXpPct =
      hero && hero.xpToNext > 0
        ? Math.min(100, Math.round((hero.xp / hero.xpToNext) * 100))
        : 100;

    const heroPortraitMap: Partial<Record<HeroId, { src: string; bg: string; border: string }>> = {
      baldur: {
        src: 'assets/hero_tank.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e3a8a, #0f172a)',
        border: '#facc15',
      },
      kai: {
        src: 'assets/hero_swordsman.png',
        bg: 'radial-gradient(circle at 50% 35%, #423318, #1a140b)',
        border: '#eab308',
      },
      sylvia: {
        src: 'assets/hero_archer.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e3a5f, #0f172a)',
        border: '#60a5fa',
      },
      ignis: {
        src: 'assets/hero_mage.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e293b, #0c1526)',
        border: '#38bdf8',
      },
      vulcan: {
        src: 'assets/hero_pyromancer.png',
        bg: 'radial-gradient(circle at 50% 35%, #7c2d12, #1c0a04)',
        border: '#f97316',
      },
      thor: {
        src: 'assets/hero_thor.png',
        bg: 'radial-gradient(circle at 50% 35%, #0c4a6e, #0f172a)',
        border: '#38bdf8',
      },
      mordred: {
        src: 'assets/hero_mordred.png',
        bg: 'radial-gradient(circle at 50% 35%, #4c1d95, #0f0720)',
        border: '#4ade80',
      },
      terrak: {
        src: 'assets/hero_terrak.png',
        bg: 'radial-gradient(circle at 50% 35%, #581c87, #111827)',
        border: '#c084fc',
      },
      warlock: {
        src: 'assets/hero_warlock.png',
        bg: 'radial-gradient(circle at 50% 35%, #3b0764, #090d16)',
        border: '#34d399',
      },
      alchemist: {
        src: 'assets/hero_alchemist.png',
        bg: 'radial-gradient(circle at 50% 35%, #14532d, #0f172a)',
        border: '#4ade80',
      },
      horus: {
        src: 'assets/hero_horus.png',
        bg: 'radial-gradient(circle at 50% 35%, #78350f, #0f172a)',
        border: '#facc15',
      },
      goku: {
        src: 'assets/hero_goku.png',
        bg: 'radial-gradient(circle at 50% 35%, #0369a1, #090d16)',
        border: '#38bdf8',
      },
    };
    const activePortrait = hero ? heroPortraitMap[hero.configId] : undefined;

    const heroPopoverHtml =
      hero && heroCfg && computed && this.openInfoKey === 'hero'
        ? `
          <div class="hud-info-popover hero-popover">
            <div class="hud-popover-head">
              <span>${heroCfg.title} ${heroCfg.name} · Lv.${hero.level} (${heroCfg.roleLabel})</span>
              <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
            </div>
            <div class="hud-popover-sub">
              ${hero.isAlive ? `HP ${Math.ceil(hero.hp)}/${hero.maxHp} · MP ${Math.floor(hero.mp)}/${computed.maxMp} (+${computed.mpRegenPerSec.toFixed(1)}/s)` : `부활 중 (${Math.ceil(hero.respawnTimer)}s)`} · ${hero.xpToNext > 0 ? `EXP ${heroXpPct}%` : 'MAX'}
            </div>
            <div class="hud-popover-stats">
              <span>⚔️ 공 ${computed.damage} (${computed.attackInterval.toFixed(2)}s)</span>
              <span>🛡️ 물${Math.round(computed.armor * 100)}/마${Math.round(computed.magicResist * 100)}%</span>
              <span>💨 이속 ${Math.round(computed.moveSpeed)}</span>
            </div>
            <div class="hud-popover-desc">✦ <strong>${heroCfg.passive.name}</strong>: ${heroCfg.passive.description}</div>
          </div>
        `
        : '';

    const heroBlockHtml =
      hero && heroCfg && computed
        ? `
        <div class="hud-slot-wrap">
          ${heroPopoverHtml}
          <div class="hero-hud-card ${state.selection.kind === 'hero' ? 'selected' : ''}" data-action="select-hero" title="클릭 또는 단축키 1로 영웅 선택/해제">
            <div class="hero-mini-avatar ${activePortrait ? 'has-sprite' : ''}" style="background:${activePortrait ? activePortrait.bg : heroCfg.color}${activePortrait ? `;border-color:${activePortrait.border}` : ''}">
              ${activePortrait ? `<img src="${activePortrait.src}" alt="${heroCfg.name}" class="hero-sprite-avatar" />` : heroCfg.roleLabel}
              <span class="hero-lv-badge">${hero.level}</span>
            </div>
            <div class="hero-bars-only">
              <div class="hp-bar-track">
                <div class="hp-bar-fill" style="width:${hero.isAlive ? Math.round((hero.hp / hero.maxHp) * 100) : 0}%"></div>
              </div>
              <div class="mp-bar-track">
                <div class="mp-bar-fill" style="width:${hero.isAlive && computed.maxMp > 0 ? Math.round((hero.mp / computed.maxMp) * 100) : 0}%"></div>
              </div>
              <div class="xp-bar-track">
                <div class="xp-bar-fill" style="width:${heroXpPct}%"></div>
              </div>
            </div>
            <span class="hud-info-toggle ${this.openInfoKey === 'hero' ? 'active' : ''}" data-action="toggle-info" data-info-key="hero" title="영웅 정보 토글">ⓘ</span>
          </div>
        </div>
      `
        : '';

    const equipSlotsHtml = state.inventory.equipmentSlots
      .map((eqId, idx) => {
        const infoKey = `equip:${idx}`;
        const isOpen = this.openInfoKey === infoKey;
        if (!eqId) {
          return `
            <div class="hud-slot-wrap">
              ${isOpen ? `
                <div class="hud-info-popover">
                  <div class="hud-popover-head">
                    <span>장비 슬롯 ${idx + 1}</span>
                    <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
                  </div>
                  <div class="hud-popover-desc">장착된 장비가 없습니다.</div>
                  <button type="button" class="btn sm primary" data-action="open-inventory">보관함에서 장착</button>
                </div>
              ` : ''}
              <button class="hud-equip-slot ${isOpen ? 'info-open' : ''}" data-action="toggle-info" data-info-key="${infoKey}">
                <span class="equip-slot-idx">${idx + 1}</span>
                <span class="slot-icon">＋</span>
              </button>
            </div>
          `;
        }
        const eq = EQUIPMENT_MAP[eqId];
        const eqLv = this.engine.getEquipmentLevel(eqId);
        return `
          <div class="hud-slot-wrap">
            ${isOpen ? `
              <div class="hud-info-popover">
                <div class="hud-popover-head">
                  <span style="color:${eq.color}">${renderEquipmentIcon(eq.id, 16)} ${eq.name}${eq.isMythic ? '' : ` · Lv.${eqLv}`}</span>
                  <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
                </div>
                <div class="hud-popover-desc">${getEquipmentDisplayDescription(eq, eqLv)}</div>
                <button type="button" class="btn sm" data-action="open-inventory">보관함에서 교체</button>
              </div>
            ` : ''}
            <button class="hud-equip-slot filled${!eq.isMythic && eqLv >= 2 ? ' upgraded' : ''} ${isOpen ? 'info-open' : ''}" style="border-color:${eq.color}" data-action="toggle-info" data-info-key="${infoKey}">
              <span class="equip-slot-idx">${idx + 1}</span>
              ${eq.isMythic ? '' : `<span class="equip-lv-tag${eqLv >= 2 ? ' high' : ''}">Lv.${eqLv}</span>`}
              <span class="slot-icon">${renderEquipmentIcon(eq.id, 24)}</span>
            </button>
          </div>
        `;
      })
      .join('');

    const quickHotkeys = ['5', '6', '7'] as const;
    const quickSlotsHtml = state.inventory.quickSlots
      .map((slot, idx) => {
        const hotkey = quickHotkeys[idx];
        const infoKey = `quick:${idx}`;
        const isOpen = this.openInfoKey === infoKey;
        const isTargeting =
          state.interactionMode.type === 'use_consumable' &&
          state.interactionMode.slotIndex === idx;
        if (!slot.itemId || slot.charges <= 0) {
          return `
            <div class="hud-slot-wrap">
              ${isOpen ? `
                <div class="hud-info-popover">
                  <div class="hud-popover-head">
                    <span>소모품 슬롯 [${hotkey}]</span>
                    <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
                  </div>
                  <div class="hud-popover-desc">보유 중인 소모품이 없습니다. 보관함에서 장착하세요.</div>
                  <button type="button" class="btn sm primary" data-action="open-inventory">보관함 열기</button>
                </div>
              ` : ''}
              <button class="quickslot-btn empty" data-action="use-quickslot" data-slot="${idx}">
                <span class="hotkey-badge">${hotkey}</span>
                <span class="slot-icon" style="opacity:0.4">＋</span>
                <span class="hud-info-toggle ${isOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="${infoKey}">ⓘ</span>
              </button>
            </div>
          `;
        }
        const cfg = CONSUMABLE_MAP[slot.itemId];
        const onCd = slot.cooldownRemaining > 0;
        return `
          <div class="hud-slot-wrap">
            ${isOpen ? `
              <div class="hud-info-popover">
                <div class="hud-popover-head">
                  <span style="color:${cfg.color}">${renderConsumableIcon(cfg.id, cfg.icon, 16)} ${cfg.name} [${hotkey}]</span>
                  <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
                </div>
                <div class="hud-popover-sub">남은 수량 x${slot.charges}${onCd ? ` · 재사용 ${Math.ceil(slot.cooldownRemaining)}s` : ''}</div>
                <div class="hud-popover-desc">${cfg.description}</div>
              </div>
            ` : ''}
            <button class="quickslot-btn ${isTargeting ? 'targeting' : ''}" data-action="use-quickslot" data-slot="${idx}" ${onCd ? 'disabled' : ''}>
              <span class="hotkey-badge">${hotkey}</span>
              <span class="charge-badge">x${slot.charges}</span>
              <span class="slot-icon">${renderConsumableIcon(cfg.id, cfg.icon, 26)}</span>
              <span class="hud-info-toggle ${isOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="${infoKey}">ⓘ</span>
              ${onCd ? `<div class="cd-overlay">${Math.ceil(slot.cooldownRemaining)}s</div>` : ''}
            </button>
          </div>
        `;
      })
      .join('');

    const skillHotkeys = ['2', '3', '4'] as const;
    const heroSkillsHtml =
      hero && heroCfg && computed
        ? heroCfg.skills
            .map((sk, idx) => {
              const slotNum = (idx + 1) as HeroSkillSlot;
              const hotkey = skillHotkeys[idx] ?? String(slotNum);
              const infoKey = `skill:${slotNum}`;
              const isOpen = this.openInfoKey === infoKey;
              const unlockLv = getHeroSkillUnlockLevel(slotNum);
              const unlocked = isHeroSkillUnlocked(hero.level, slotNum);
              const cd = hero.skillCooldowns[idx];
              const effectiveCd = Math.max(1, Math.round(sk.cooldown * computed.skillCooldownMult));
              const manaCost = Math.max(0, Math.round((sk.manaCost ?? 40) * computed.manaCostMult));
              const noMana = unlocked && hero.mp < manaCost;
              const onCooldown = unlocked && (cd > 0 || noMana || !hero.isAlive);
              const isAutoCast = unlocked && Boolean(hero.autoCastSlots?.[idx]);
              const isTargeting =
                unlocked &&
                !noMana &&
                state.interactionMode.type === 'cast_skill' &&
                state.interactionMode.skillSlot === slotNum;
              const displaySkillName = sk.name.replace(/\s*\([^)]*\)/g, '').trim();
              return `
                <div class="hud-slot-wrap">
                  ${isOpen ? `
                    <div class="hud-info-popover">
                      <div class="hud-popover-head">
                        <span style="color:${unlocked ? heroCfg.accentColor : '#94a3b8'}">${sk.name} [${hotkey}]</span>
                        <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
                      </div>
                      <div class="hud-popover-sub">${unlocked ? `마나 ${manaCost} · 쿨타임 ${effectiveCd}s · 자동시전 ${isAutoCast ? 'ON' : 'OFF'}` : `Lv.${unlockLv} 해금`}</div>
                      <div class="hud-popover-desc">${sk.description}</div>
                    </div>
                  ` : ''}
                  <button class="hero-skill-btn ${isAutoCast ? 'auto-cast' : ''} ${isTargeting ? 'targeting' : ''} ${unlocked ? `${noMana ? 'no-mana ' : ''}${onCooldown ? 'on-cooldown' : ''}` : 'locked'}" data-action="cast-hero-skill" data-skill-slot="${slotNum}" ${!unlocked ? 'disabled' : ''}>
                    <span class="hotkey-badge">${hotkey}</span>
                    <span class="charge-badge" style="background:${unlocked ? (noMana ? '#1e293b' : '#1d4ed8') : '#334155'}">${unlocked ? manaCost : `Lv${unlockLv}`}</span>
                    <span class="hero-skill-label ${slotNum === 3 ? 'ultimate' : ''}">${displaySkillName}</span>
                    <span class="hud-info-toggle ${isOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="${infoKey}">ⓘ</span>
                    ${unlocked && cd > 0 ? `<div class="cd-overlay">${Math.ceil(cd)}s</div>` : unlocked && noMana ? `<div class="cd-overlay mana-overlay">${manaCost}</div>` : ''}
                  </button>
                </div>
              `;
            })
            .join('')
        : '';

    const stashCount = this.engine.getTotalStashCount();
    const invOpen = this.openInfoKey === 'inv';
    const shopOpen = this.openInfoKey === 'shop';
    const invBtnHtml = `
      <div class="hud-slot-wrap">
        ${invOpen ? `
          <div class="hud-info-popover">
            <div class="hud-popover-head">
              <span>🎒 보관함 [Q]</span>
              <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
            </div>
            <div class="hud-popover-desc">보유 중인 영웅 장비 및 소모품을 관리하고 장착합니다. (보유 ${stashCount}개)</div>
          </div>
        ` : ''}
        <button class="hud-menu-btn ${state.activeOverlay === 'inventory' ? 'active' : ''}" data-action="open-inventory">
          <span class="hotkey-badge">Q</span>
          ${stashCount > 0 ? `<span class="charge-badge">${stashCount}</span>` : ''}
          <span class="slot-icon">🎒</span>
          <span class="hud-info-toggle ${invOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="inv">ⓘ</span>
        </button>
      </div>
    `;
    const shopBtnHtml = `
      <div class="hud-slot-wrap">
        ${shopOpen ? `
          <div class="hud-info-popover">
            <div class="hud-popover-head">
              <span>🛒 다이아 상점 [W]</span>
              <button type="button" class="hud-popover-close" data-action="close-info">✕</button>
            </div>
            <div class="hud-popover-desc">보유 💎 ${state.diamonds.toLocaleString()} — 소모품과 영웅 장비를 구매하거나 합성합니다.</div>
          </div>
        ` : ''}
        <button class="hud-menu-btn shop-btn ${state.activeOverlay === 'shop' ? 'active' : ''}" data-action="open-shop">
          <span class="hotkey-badge">W</span>
          <span class="charge-badge diamond-badge">💎${this.formatCompactDiamonds(state.diamonds)}</span>
          <span class="slot-icon">🛒</span>
          <span class="hud-info-toggle ${shopOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="shop">ⓘ</span>
        </button>
      </div>
    `;

    this.bottomHudEl.innerHTML = `
      <div class="bottom-hero-strip">${heroBlockHtml}</div>
      <div class="hud-divider"></div>
      <div class="bottom-action-row">
        ${equipSlotsHtml}
        <div class="hud-divider"></div>
        ${heroSkillsHtml}
        <div class="hud-divider"></div>
        ${quickSlotsHtml}
        <div class="hud-divider"></div>
        ${invBtnHtml}
        ${shopBtnHtml}
      </div>
    `;
  }

  private renderRadialMenu(state: GameState): void {
    if (
      (state.phase !== 'playing' && state.phase !== 'paused') ||
      state.activeOverlay !== 'none' ||
      state.interactionMode.type === 'set_rally' ||
      state.interactionMode.type === 'use_consumable' ||
      state.interactionMode.type === 'cast_skill'
    ) {
      if (this.lastRadialSignature !== 'hidden') {
        this.lastRadialSignature = 'hidden';
        this.radialLayerEl.innerHTML = '';
        this.hoveredRadialKey = null;
      }
      return;
    }

    const posStyle = (worldX: number, worldY: number): string => {
      let pctX = (worldX / state.map.width) * 100;
      let pctY = (worldY / state.map.height) * 100;
      if (this.worldToScreenProjector) {
        const proj = this.worldToScreenProjector(worldX, worldY);
        pctX = proj.pctX;
        pctY = proj.pctY;
      }
      return `left: clamp(74px, ${pctX.toFixed(2)}%, calc(100% - 74px)); top: clamp(74px, ${pctY.toFixed(2)}%, calc(100% - 74px));`;
    };

    // Case 1: Empty Build Plot selected -> Iconic 4-corner Kingdom Rush Build Ring!
    if (state.selection.kind === 'node') {
      const nodeId = state.selection.nodeId;
      const node = state.map.buildNodes.find((n) => n.id === nodeId);
      if (!node || state.towers.some((t) => t.nodeId === nodeId)) {
        if (this.lastRadialSignature !== 'empty') {
          this.lastRadialSignature = 'empty';
          this.radialLayerEl.innerHTML = '';
          this.hoveredRadialKey = null;
        }
        return;
      }

      const items: Array<{ type: TowerBaseType; icon: string; posClass: string }> = [
        { type: 'archer', icon: '🏹', posClass: 'pos-tl' },
        { type: 'barracks', icon: '🛡️', posClass: 'pos-tr' },
        { type: 'mage', icon: '🪄', posClass: 'pos-bl' },
        { type: 'artillery', icon: '💣', posClass: 'pos-br' },
      ];

      const affordSig = items
        .map((it) => (state.gold >= TOWER_CONFIGS[it.type].tiers[0].cost ? '1' : '0'))
        .join('');
      const radialSig = `node:${this.renderMode}:${nodeId}:${affordSig}`;
      if (radialSig === this.lastRadialSignature) return;
      this.lastRadialSignature = radialSig;

      const buttonsHtml = items
        .map((it) => {
          const fam = TOWER_CONFIGS[it.type];
          const t1 = fam.tiers[0];
          const canAfford = state.gold >= this.engine.getEffectiveEvolutionCost(t1.cost);
          return `
            <button class="radial-btn build-${it.type} ${it.posClass}" data-action="build" data-node-id="${nodeId}" data-type="${it.type}" data-hover-key="build:${it.type}" ${canAfford ? '' : 'disabled'}>
              <span class="radial-icon">${it.icon}</span>
              <span class="radial-cost ${canAfford ? '' : 'cant-afford'}">${this.engine.getEffectiveEvolutionCost(t1.cost)}</span>
            </button>
          `;
        })
        .join('');

      this.radialLayerEl.innerHTML = `
        <div class="radial-anchor" style="${posStyle(node.position.x, node.position.y)}">
          <div class="radial-ring-frame"></div>
          ${buttonsHtml}
        </div>
      `;
      return;
    }

    // Case 2: Built Tower selected -> Upgrade / 4-Tier A-B Evolution / Overclock / Rally / Sell Ring!
    if (state.selection.kind === 'tower') {
      const towerId = state.selection.towerId;
      const tower = state.towers.find((t) => t.id === towerId);
      if (!tower) {
        if (this.lastRadialSignature !== 'empty') {
          this.lastRadialSignature = 'empty';
          this.radialLayerEl.innerHTML = '';
          this.hoveredRadialKey = null;
        }
        return;
      }

      const family = TOWER_CONFIGS[tower.type];
      const refund = Math.round(tower.totalInvestedGold * 0.7);
      let affordSig = '';
      if (tower.tier < 3) {
        const nextTier = (tower.tier + 1) as 2 | 3;
        const nextStats = getTowerStats(tower.type, nextTier, null);
        affordSig = state.gold >= this.engine.getEffectiveEvolutionCost(nextStats.cost) ? '1' : '0';
      } else if (tower.tier === 3) {
        affordSig = family.specializations
          .map((spec) => {
            const actualCost = this.engine.getEffectiveEvolutionCost(spec.cost);
            return `${actualCost}:${state.gold >= actualCost ? '1' : '0'}`;
          })
          .join(',');
      } else {
        const ocCost = this.engine.getEffectiveOverclockCost(tower.type, tower.overclockLevel);
        affordSig = `${ocCost}:${state.gold >= ocCost ? '1' : '0'}`;
      }

      const radialSig = `tower:${this.renderMode}:${tower.id}:${tower.tier}:${tower.specializationId ?? ''}:${tower.overclockLevel}:${refund}:${affordSig}`;
      if (radialSig === this.lastRadialSignature) return;
      this.lastRadialSignature = radialSig;

      const buttons: string[] = [];

      if (tower.tier < 3) {
        const nextTier = (tower.tier + 1) as 2 | 3;
        const nextStats = getTowerStats(tower.type, nextTier, null);
        const canAfford = state.gold >= this.engine.getEffectiveEvolutionCost(nextStats.cost);
        buttons.push(`
          <button class="radial-btn pos-top" data-action="upgrade" data-tower-id="${tower.id}" data-hover-key="upgrade:${tower.id}" ${canAfford ? '' : 'disabled'}>
            <span class="radial-icon">⬆️</span>
            <span class="radial-cost ${canAfford ? '' : 'cant-afford'}">${this.engine.getEffectiveEvolutionCost(nextStats.cost)}</span>
          </button>
        `);
      } else if (tower.tier === 3) {
        const specIcons: Record<TowerSpecializationId, string> = {
          paladins: '✝️',
          barbarians: '🪓',
          magic_school: '🎓',
          rangers: '🌿',
          musketeers: '🎯',
          catapult: '🎆',
          arcane_wizard: '💎',
          sorcerer: '💀',
          chronomancer: '⏳',
          big_bertha: '🚀',
          tesla: '⚡',
          inferno_tower: '🔥',
        };
        family.specializations.forEach((spec, idx) => {
          const actualCost = this.engine.getEffectiveEvolutionCost(spec.cost);
          const canAfford = state.gold >= actualCost;
          const posClass =
            family.specializations.length >= 3
              ? idx === 0
                ? 'pos-tl'
                : idx === 1
                  ? 'pos-tr'
                  : 'pos-left'
              : idx === 0
                ? 'pos-tl'
                : 'pos-tr';
          buttons.push(`
            <button class="radial-btn evo-btn ${posClass}" data-action="evolve" data-tower-id="${tower.id}" data-spec-id="${spec.id}" data-hover-key="evolve:${spec.id}" ${canAfford ? '' : 'disabled'}>
              <span class="radial-icon">${specIcons[spec.id]}</span>
              <span class="radial-sub">${spec.shortLabel}</span>
              <span class="radial-cost ${canAfford ? '' : 'cant-afford'}">${actualCost}</span>
            </button>
          `);
        });
      } else {
        const ocCost = this.engine.getEffectiveOverclockCost(tower.type, tower.overclockLevel);
        const canAfford = state.gold >= ocCost;
        buttons.push(`
          <button class="radial-btn evo-btn pos-top" data-action="overclock" data-tower-id="${tower.id}" data-hover-key="overclock:${tower.id}" ${canAfford ? '' : 'disabled'}>
            <span class="radial-icon">⚡</span>
            <span class="radial-sub">강화+${tower.overclockLevel + 1}</span>
            <span class="radial-cost ${canAfford ? '' : 'cant-afford'}">${ocCost}</span>
          </button>
        `);
      }

      if (tower.type === 'barracks' || tower.specializationId === 'sorcerer') {
        buttons.push(`
          <button class="radial-btn rally-btn pos-right" data-action="rally" data-tower-id="${tower.id}" data-hover-key="rally:${tower.id}">
            <span class="radial-icon">🚩</span>
            <span class="radial-sub">${tower.specializationId === 'sorcerer' ? '골렘' : '집결'}</span>
          </button>
        `);
      }

      buttons.push(`
        <button class="radial-btn sell-btn pos-bottom" data-action="sell" data-tower-id="${tower.id}" data-hover-key="sell:${tower.id}">
          <span class="radial-icon">💰</span>
          <span class="radial-cost refund">+${refund}</span>
        </button>
      `);

      this.radialLayerEl.innerHTML = `
        <div class="radial-anchor" style="${posStyle(tower.position.x, tower.position.y)}">
          <div class="radial-ring-frame"></div>
          ${buttons.join('')}
        </div>
      `;
      return;
    }

    if (this.lastRadialSignature !== 'none') {
      this.lastRadialSignature = 'none';
      this.radialLayerEl.innerHTML = '';
      this.hoveredRadialKey = null;
    }
  }

  private renderSidePanel(state: GameState): void {
    const hoverCard = this.renderHoverPreviewCard(state);
    const targetOpen = this.openInfoKey === 'target';
    const modOpen = this.openInfoKey === 'modifiers';

    let compactTargetHtml = '';
    let targetPopoverHtml = '';

    if (state.selection.kind === 'tower') {
      const selectedTowerId = state.selection.towerId;
      const tower = state.towers.find((t) => t.id === selectedTowerId);
      if (tower) {
        const family = TOWER_CONFIGS[tower.type];
        const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
        const iconMap: Record<TowerBaseType, string> = {
          barracks: '🛡️',
          archer: '🏹',
          mage: '🪄',
          artillery: '💣',
        };
        let hpLabel = `⚔️ ${Math.round(stats.damage * (1 + tower.overclockLevel * family.overclock.damageBonusPerLevel))}`;
        if (stats.unitStats) {
          const soldiers = state.soldiers.filter((s) => s.towerId === tower.id);
          const alive = soldiers.filter((s) => s.isAlive);
          const curHp = alive.reduce((acc, s) => acc + Math.ceil(s.hp), 0);
          const maxHp = soldiers.length * Math.round(stats.unitStats.maxHp * (1 + tower.overclockLevel * family.overclock.hpBonusPerLevel));
          hpLabel = `♥ ${curHp}/${maxHp}`;
        }
        compactTargetHtml = `
          <button type="button" class="target-compact-pill ${targetOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="target">
            <span class="target-compact-icon">${iconMap[tower.type]}</span>
            <span class="target-compact-name" style="color:${stats.accentColor}">${stats.name}</span>
            <span class="target-compact-hp">${hpLabel}</span>
            <span class="hud-info-toggle inline ${targetOpen ? 'active' : ''}">ⓘ</span>
          </button>
        `;
        if (targetOpen) {
          const fullCard = this.renderSelectedTowerCard(state);
          if (fullCard) {
            targetPopoverHtml = `<div class="hud-info-popover target-popover"><button type="button" class="hud-popover-close float" data-action="close-info">✕</button>${fullCard}</div>`;
          }
        }
      }
    } else if (state.selection.kind === 'enemy') {
      const selectedEnemyId = state.selection.enemyId;
      const enemy = state.enemies.find((e) => e.id === selectedEnemyId && e.hp > 0);
      if (enemy) {
        const cfg = ENEMY_MAP[enemy.configId];
        const hpPct = Math.max(0, Math.min(100, Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100)));
        const icon = enemy.archetype === 'boss' ? '💀' : enemy.isFlying ? '🦇' : '👾';
        compactTargetHtml = `
          <button type="button" class="target-compact-pill ${targetOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="target">
            <span class="target-compact-icon">${icon}</span>
            <span class="target-compact-name" style="color:${cfg?.accentColor ?? '#fca5a5'}">${cfg?.name ?? enemy.configId}</span>
            <span class="target-mini-hp-bar"><span class="target-mini-hp-fill" style="width:${hpPct}%"></span></span>
            <span class="target-compact-hp">${Math.ceil(enemy.hp)}/${enemy.maxHp}</span>
            <span class="hud-info-toggle inline ${targetOpen ? 'active' : ''}">ⓘ</span>
          </button>
        `;
        if (targetOpen) {
          const fullCard = this.renderSelectedEnemyCard(state);
          if (fullCard) {
            targetPopoverHtml = `<div class="hud-info-popover target-popover"><button type="button" class="hud-popover-close float" data-action="close-info">✕</button>${fullCard}</div>`;
          }
        }
      }
    }

    if (!compactTargetHtml) {
      compactTargetHtml = `
        <div class="target-compact-pill empty">
          <span class="target-compact-icon">📋</span>
          <span class="target-compact-name">대상 없음</span>
        </div>
      `;
    }

    let hoverSideClass = 'dock-left';
    if (hoverCard) {
      let anchorX: number | null = null;
      if (state.selection.kind === 'node') {
        const nodeId = state.selection.nodeId;
        anchorX = state.map.buildNodes.find((n) => n.id === nodeId)?.position.x ?? null;
      } else if (state.selection.kind === 'tower') {
        const towerId = state.selection.towerId;
        anchorX = state.towers.find((t) => t.id === towerId)?.position.x ?? null;
      }
      if (anchorX !== null && anchorX < state.map.width * 0.5) {
        hoverSideClass = 'dock-right';
      }
    }

    const hoverPopoverHtml = hoverCard
      ? `<div class="hud-info-popover target-popover hover-popover ${hoverSideClass}">${hoverCard}</div>`
      : '';

    const modCount = state.modifiers.appliedCards.length;
    const modBtnHtml =
      modCount > 0
        ? `
          <div class="hud-slot-wrap">
            ${modOpen ? `<div class="hud-info-popover target-popover"><button type="button" class="hud-popover-close float" data-action="close-info">✕</button>${this.renderAppliedModifiersCard(state)}</div>` : ''}
            <button type="button" class="hud-menu-btn compact-icon-btn ${modOpen ? 'active' : ''}" data-action="toggle-info" data-info-key="modifiers" title="적용된 웨이브 카드">
              <span class="charge-badge">${modCount}</span>
              <span class="slot-icon">🃏</span>
            </button>
          </div>
        `
        : '';

    const affinityBtnHtml = `
      <button type="button" class="hud-menu-btn compact-icon-btn" data-action="open-affinity" title="공격·아머 상성표 보기 (단축키 E)">
        <span class="hotkey-badge">E</span>
        <span class="slot-icon">⚔️</span>
      </button>
    `;

    this.sidePanelEl.innerHTML = `
      <div class="target-strip-wrap">
        ${hoverPopoverHtml || targetPopoverHtml}
        ${compactTargetHtml}
      </div>
      ${modBtnHtml}
      ${affinityBtnHtml}
    `;
  }

  private renderSelectedTowerCard(state: GameState): string | null {
    if (state.selection.kind !== 'tower') return null;
    const selectedTowerId = state.selection.towerId;
    const tower = state.towers.find((t) => t.id === selectedTowerId);
    if (!tower) return null;

    const family = TOWER_CONFIGS[tower.type];
    const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
    const spec =
      tower.specializationId
        ? family.specializations.find((s) => s.id === tower.specializationId) ?? null
        : null;

    const iconMap: Record<TowerBaseType, string> = {
      barracks: '🛡️',
      archer: '🏹',
      mage: '🪄',
      artillery: '💣',
    };
    const dmgTypeMap: Record<string, string> = {
      physical: '물리',
      magic: '마법',
      true: '고정',
    };
    const domainMap: Record<string, string> = {
      ground: '지상',
      both: '지상·공중',
      air: '공중',
    };
    const styleMeta = ATTACK_STYLE_META[stats.attackStyle];

    const oc = family.overclock;
    const ocDamageMult = 1 + tower.overclockLevel * oc.damageBonusPerLevel;
    const effectiveDamage = Math.round(stats.damage * ocDamageMult);
    const effectiveRange =
      tower.type === 'archer'
        ? Math.round((stats.rallyRange ?? stats.range) * state.modifiers.archerRangeMult)
        : (stats.rallyRange ?? stats.range);
    const refund = Math.round(tower.totalInvestedGold * 0.7);

    const tierBadge =
      tower.tier === 4
        ? `4단계 전직${tower.overclockLevel > 0 ? ` · ⚡+${tower.overclockLevel}` : ''}`
        : `Tier ${tower.tier}`;

    const roleDesc = spec ? spec.roleSummary : family.roleDescription;

    let unitSectionHtml = '';
    if (stats.unitStats) {
      const soldiers = state.soldiers.filter((s) => s.towerId === tower.id);
      const aliveCount = soldiers.filter((s) => s.isAlive).length;
      const ocHpMult = 1 + tower.overclockLevel * oc.hpBonusPerLevel;
      const effHp = Math.round(stats.unitStats.maxHp * ocHpMult);
      unitSectionHtml = `
        <div class="selected-tower-subbox">
          <div class="selected-tower-subhead">⚔️ 배치 병사 (${aliveCount}/${soldiers.length} 생존)</div>
          <div class="desc-text">체력 ${effHp} · 방어력 ${Math.round(stats.unitStats.armor * 100)}% · 재소환 ${stats.unitStats.respawnTime}s</div>
        </div>
      `;
    }

    const abilitiesHtml =
      spec && spec.abilities.length > 0
        ? `
          <div class="selected-tower-abilities">
            <div class="selected-tower-subhead">✦ 특수 능력</div>
            ${spec.abilities
              .map(
                (ab) =>
                  `<div class="evo-ability-tag"><strong>${ab.name}</strong>: ${ab.description}</div>`,
              )
              .join('')}
          </div>
        `
        : '';

    let nextStepHtml = '';
    if (tower.tier < 3) {
      const nextTier = (tower.tier + 1) as 2 | 3;
      const next = getTowerStats(tower.type, nextTier, null);
      nextStepHtml = `
        <div class="selected-tower-subbox">
          <div class="selected-tower-subhead">⬆️ 다음 업그레이드: ${next.name} (${next.cost}G)</div>
          <div class="desc-text">공격력 ${next.damage} · 사거리 ${next.rallyRange ?? next.range}</div>
        </div>
      `;
    } else if (tower.tier === 3) {
      nextStepHtml = `
        <div class="selected-tower-subbox">
          <div class="selected-tower-subhead">★ 4단계 전직 가능</div>
          ${family.specializations
            .map((sp) => {
              const spMeta = ATTACK_STYLE_META[sp.attackStyle];
              return `<div class="desc-text"><span style="color:${sp.accentColor};font-weight:800">[${sp.branch}] ${sp.shortLabel} (${spMeta.icon}${spMeta.label} · ${this.engine.getEffectiveEvolutionCost(sp.cost)}G)</span>: ${sp.roleSummary}</div>`;
            })
            .join('')}
        </div>
      `;
    }

    return `
      <div class="panel-card selected-tower-card">
        <div class="panel-header">
          <span class="panel-title" style="color:${stats.accentColor}">${iconMap[tower.type]} ${stats.name}</span>
          <div class="hud-group" style="gap:4px">
            <button type="button" class="affinity-inline-btn" data-action="open-affinity" title="공격·아머 상성표 보기 (단축키 E)">⚔️ 상성표</button>
            <span class="badge ${tower.tier === 4 ? 'tier4' : ''}">${tierBadge}</span>
          </div>
        </div>
        <div class="desc-text" style="color:#f8fafc">${roleDesc}</div>
        <div class="selected-tower-stats-grid">
          <div class="selected-stat-pill"><span>공격력</span><strong>${effectiveDamage}</strong></div>
          <div class="selected-stat-pill"><span>공속</span><strong>${stats.attackInterval > 0 ? `${stats.attackInterval.toFixed(2)}s` : '근접'}</strong></div>
          <div class="selected-stat-pill"><span>사거리</span><strong>${effectiveRange}</strong></div>
          <div class="selected-stat-pill"><span>유형</span><strong>${styleMeta.icon}${styleMeta.label}(${dmgTypeMap[stats.damageType] ?? stats.damageType}) · ${domainMap[stats.targetDomain] ?? stats.targetDomain}</strong></div>
        </div>
        ${this.renderAttackMatchupStrip(stats.attackStyle)}
        ${unitSectionHtml}
        ${abilitiesHtml}
        ${nextStepHtml}
        <div class="selected-tower-footer">
          <span>누적 투자 ${tower.totalInvestedGold}G</span>
          <span style="color:#fca5a5">철거 환급 +${refund}G</span>
        </div>
      </div>
    `;
  }

  private renderSelectedEnemyCard(state: GameState): string | null {
    if (state.selection.kind !== 'enemy') return null;
    const selectedEnemyId = state.selection.enemyId;
    const enemy = state.enemies.find((e) => e.id === selectedEnemyId && e.hp > 0);
    if (!enemy) return null;

    const cfg = ENEMY_MAP[enemy.configId];
    const hpPct = Math.max(0, Math.min(100, Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100)));
    const dmgType = cfg?.damageType === 'magic' ? '마법' : '물리';
    const domainTag = enemy.archetype === 'boss' ? '보스' : enemy.isFlying ? '공중' : '지상';
    const icon = enemy.archetype === 'boss' ? '💀' : enemy.isFlying ? '🦇' : '👾';

    const statusLabels: Record<string, string> = {
      stun: '기절',
      root: '속박',
      freeze: '빙결',
      slow: '둔화',
      poison: '중독',
      burn: '화상',
      curse: '저주',
      armor_shred: '방어↓',
      mr_shred: '마저↓',
    };
    const statusHtml =
      enemy.statusEffects.length > 0
        ? `
          <div class="selected-tower-subbox">
            <div class="selected-tower-subhead">⚡ 적용 중인 상태이상</div>
            <div class="enemy-status-tags">
              ${enemy.statusEffects
                .map(
                  (s) =>
                    `<span class="enemy-status-tag">${statusLabels[s.type] ?? s.type} ${s.remaining.toFixed(1)}s</span>`,
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    return `
      <div class="panel-card selected-tower-card">
        <div class="panel-header">
          <span class="panel-title" style="color:${cfg?.accentColor ?? '#fca5a5'}">${icon} ${cfg?.name ?? enemy.configId}</span>
          <div class="hud-group" style="gap:4px">
            <button type="button" class="affinity-inline-btn" data-action="open-affinity" title="공격·아머 상성표 보기 (단축키 E)">⚔️ 상성표</button>
            <span class="badge ${enemy.archetype === 'boss' ? 'tier4' : ''}">${domainTag} · W${enemy.waveNumber}</span>
          </div>
        </div>
        <div class="enemy-hp-wrap">
          <div class="enemy-hp-track">
            <div class="enemy-hp-fill" style="width:${hpPct}%"></div>
          </div>
          <span class="enemy-hp-text">${Math.ceil(enemy.hp)} / ${enemy.maxHp}</span>
          ${this.renderArmorTypeChip(enemy.armorType)}
        </div>
        <div class="selected-tower-stats-grid">
          <div class="selected-stat-pill"><span>공격력</span><strong>${enemy.damage} (${dmgType})</strong></div>
          <div class="selected-stat-pill"><span>이동속도</span><strong>${Math.round(enemy.moveSpeed)}</strong></div>
          <div class="selected-stat-pill"><span>물리방어</span><strong>${Math.round(enemy.armor * 100)}%</strong></div>
          <div class="selected-stat-pill"><span>마법저항</span><strong>${Math.round(enemy.magicResist * 100)}%</strong></div>
        </div>
        ${this.renderArmorMatchupStrip(enemy.armorType)}
        ${statusHtml}
        ${enemy.configId === 'banshee' ? '<div class="desc-text" style="color:#67e8f9;font-weight:700">👻 영혼 아머: 타격·관통·폭발 면역 (마법 130% · 원소 100% · 화학 80% 피해 적용)</div>' : ''}
        <div class="selected-tower-footer">
          <span style="color:#fde047">처치 보상 +${enemy.goldReward}G</span>
          <span style="color:#fca5a5">라이프 피해 -${enemy.livesCost}</span>
        </div>
      </div>
    `;
  }

  private renderHoverPreviewCard(state: GameState): string | null {
    if (!this.hoveredRadialKey) return null;
    const [kind, val] = this.hoveredRadialKey.split(':');

    if (kind === 'build') {
      const fam = TOWER_CONFIGS[val as TowerBaseType];
      if (!fam) return null;
      const t1 = fam.tiers[0];
      return `
        <div class="panel-card">
          <div class="info-highlight-box">
            <div class="build-option-top">
              <span style="color:${t1.accentColor}">🔨 ${fam.name} ${this.renderAttackStyleChip(t1.attackStyle, true)}</span>
              <span class="cost-tag">${this.engine.getEffectiveEvolutionCost(t1.cost)}G</span>
            </div>
            <div class="desc-text" style="color:#f8fafc">${fam.roleDescription}</div>
            <div class="desc-text">공격력 ${t1.damage} · 사거리 ${t1.rallyRange ?? t1.range} · ${t1.targetDomain === 'both' ? '지상+공중' : '지상 전용'}</div>
            ${this.renderAttackMatchupStrip(t1.attackStyle)}
          </div>
        </div>
      `;
    }

    if (kind === 'upgrade') {
      const tower = state.towers.find((t) => t.id === val);
      if (!tower || tower.tier >= 3) return null;
      const nextTier = (tower.tier + 1) as 2 | 3;
      const next = getTowerStats(tower.type, nextTier, null);
      return `
        <div class="panel-card">
          <div class="info-highlight-box">
            <div class="build-option-top">
              <span style="color:#fde047">⬆️ ${next.name} (Tier ${nextTier}) ${this.renderAttackStyleChip(next.attackStyle, true)}</span>
              <span class="cost-tag">${this.engine.getEffectiveEvolutionCost(next.cost)}G</span>
            </div>
            <div class="desc-text" style="color:#f8fafc">공격력 ${next.damage} · 사거리 ${next.rallyRange ?? next.range}${next.unitStats ? ` · 병사 HP ${next.unitStats.maxHp} / 방어 ${Math.round(next.unitStats.armor * 100)}%` : ''}</div>
          </div>
        </div>
      `;
    }

    if (kind === 'evolve') {
      for (const fam of TOWER_LIST) {
        const spec = fam.specializations.find((s) => s.id === val);
        if (!spec) continue;
        const actualCost = this.engine.getEffectiveEvolutionCost(spec.cost);
        const abHtml = spec.abilities
          .map((ab) => `<div class="evo-ability-tag">✦ ${ab.name}: ${ab.description}</div>`)
          .join('');
        return `
          <div class="panel-card">
            <div class="info-highlight-box">
              <div class="build-option-top">
                <span style="color:${spec.accentColor}">★ [${spec.branch}안] ${spec.name} ${this.renderAttackStyleChip(spec.attackStyle, true)}</span>
                <span class="cost-tag">${actualCost}G</span>
              </div>
              <div class="desc-text" style="color:#f8fafc">${spec.roleSummary}</div>
              ${this.renderAttackMatchupStrip(spec.attackStyle)}
              ${abHtml}
            </div>
          </div>
        `;
      }
    }

    if (kind === 'overclock') {
      const tower = state.towers.find((t) => t.id === val);
      if (!tower) return null;
      const oc = TOWER_CONFIGS[tower.type].overclock;
      const cost = this.engine.getEffectiveOverclockCost(tower.type, tower.overclockLevel);
      return `
        <div class="panel-card">
          <div class="info-highlight-box">
            <div class="build-option-top">
              <span style="color:#38bdf8">⚡ 오버클럭 Lv.${tower.overclockLevel + 1}</span>
              <span class="cost-tag">${cost}G</span>
            </div>
            <div class="desc-text" style="color:#f8fafc">공격력 +${Math.round(oc.damageBonusPerLevel * 100)}%${oc.hpBonusPerLevel > 0 ? `, 병사/소환수 체력 +${Math.round(oc.hpBonusPerLevel * 100)}%` : ''}${tower.type === 'barracks' ? ', 오버클럭 10마다 병사 +1명 추가' : ''} 영구 증가 (무한 강화)</div>
          </div>
        </div>
      `;
    }

    if (kind === 'rally') {
      return `
        <div class="panel-card">
          <div class="info-highlight-box">
            <strong style="color:#93c5fd;font-size:12.5px">🚩 집결지 / 골렘 위치 변경</strong>
            <div class="desc-text" style="color:#f8fafc">클릭 후 사거리 안의 길목을 지정하면 병사(또는 바위 골렘)가 즉시 재배치됩니다.</div>
          </div>
        </div>
      `;
    }

    if (kind === 'sell') {
      const tower = state.towers.find((t) => t.id === val);
      if (!tower) return null;
      const refund = Math.round(tower.totalInvestedGold * 0.7);
      return `
        <div class="panel-card">
          <div class="info-highlight-box">
            <strong style="color:#fca5a5;font-size:12.5px">💰 타워 철거 및 환급 (+${refund}G)</strong>
            <div class="desc-text" style="color:#f8fafc">누적 투자 골드의 70%를 돌려받고 건설 슬롯을 비웁니다.</div>
          </div>
        </div>
      `;
    }

    return null;
  }

  private renderAppliedModifiersCard(state: GameState): string {
    const chips = state.modifiers.appliedCards
      .map((c) => `<span class="modifier-chip">✦ ${c.title}${c.count > 1 ? ` x${c.count}` : ''}</span>`)
      .join('');
    return `
      <div class="panel-card">
        <div class="panel-header">
          <span class="panel-title">✨ 적용 중인 로그라이트 강화</span>
          <span class="badge tier4">${state.modifiers.appliedCards.length}종</span>
        </div>
        <div class="modifier-chips">${chips}</div>
      </div>
    `;
  }

  // ==================== INVENTORY & SHOP OVERLAY MODAL ====================

  private renderOverlayModal(state: GameState): void {
    if (state.activeOverlay === 'none') {
      this.overlayModalEl.classList.add('hidden');
      return;
    }
    this.overlayModalEl.classList.remove('hidden');

    if (state.activeOverlay === 'inventory') {
      this.renderInventoryContent(state);
    } else if (state.activeOverlay === 'shop') {
      this.renderShopContent(state);
    } else {
      this.renderAffinityContent(state);
    }
  }

  private renderAffinityContent(state: GameState): void {
    const inLobby = state.phase === 'hero_select';
    const headerCols = ARMOR_TYPE_ORDER.map((armor) => {
      const am = ARMOR_TYPE_META[armor];
      return `<th style="color:${am.color}" title="${this.escapeHtml(am.desc)}">${am.icon} ${am.label}</th>`;
    }).join('');

    const matrixRows = ATTACK_STYLE_ORDER.map((style) => {
      const sm = ATTACK_STYLE_META[style];
      const cells = ARMOR_TYPE_ORDER.map((armor) => {
        const mult = AFFINITY_TABLE[style][armor];
        const cls =
          mult === 0
            ? 'aff-immune'
            : mult >= 1.25
              ? 'aff-high'
              : mult >= 1.15
                ? 'aff-good'
                : mult <= 0.85
                  ? 'aff-weak'
                  : 'aff-neutral';
        const text = mult === 0 ? '면역 (0%)' : `${Math.round(mult * 100)}%`;
        return `<td class="${cls}">${text}</td>`;
      }).join('');
      return `
        <tr>
          <th style="color:${sm.color}" title="${this.escapeHtml(sm.desc)}">${sm.icon} ${sm.label}</th>
          ${cells}
        </tr>
      `;
    }).join('');

    const attackLegend = ATTACK_STYLE_ORDER.map((style) => {
      const sm = ATTACK_STYLE_META[style];
      return `
        <div class="affinity-legend-card" style="border-color:${sm.color}55">
          <div class="affinity-legend-head" style="color:${sm.color}">${sm.icon} ${sm.label}</div>
          <div class="affinity-legend-desc">${sm.desc}</div>
          <div class="affinity-legend-ex">${sm.examples}</div>
        </div>
      `;
    }).join('');

    const armorLegend = ARMOR_TYPE_ORDER.map((armor) => {
      const am = ARMOR_TYPE_META[armor];
      return `
        <div class="affinity-legend-card" style="border-color:${am.color}55">
          <div class="affinity-legend-head" style="color:${am.color}">${am.icon} ${am.label}</div>
          <div class="affinity-legend-desc">${am.desc}</div>
          <div class="affinity-legend-ex">${am.examples}</div>
        </div>
      `;
    }).join('');

    const navBtns = inLobby
      ? `<button class="btn" data-action="close-overlay">닫기 (ESC)</button>`
      : `
        <button class="btn" data-action="switch-overlay" data-overlay="inventory">🎒 보관함</button>
        <button class="btn shop-btn" data-action="switch-overlay" data-overlay="shop">🛒 상점</button>
        <button class="btn" data-action="close-overlay">닫기 (ESC)</button>
      `;

    this.overlayModalEl.innerHTML = `
      <div class="overlay-modal affinity-modal">
        <div class="modal-top-bar">
          <h2>⚔️ 공격 형태 × 아머 형태 상성표</h2>
          <div class="hud-group">
            ${navBtns}
          </div>
        </div>
        <div class="affinity-rules-box">
          <strong>적용 규칙:</strong> 상성 배율은 <strong>아군(타워·영웅·병영·아이템) → 적군</strong> 공격에만 적용됩니다. (적 → 아군 공격은 기존 물방/마저만 적용)<br />
          기존 <strong>물리 방어력 / 마법 저항력</strong> 경감 이후 상성 배율이 곱연산되며, <strong>고정 피해(true)</strong>는 방어와 상성을 모두 무시해 <strong>100%</strong> 들어갑니다.
        </div>
        <div class="affinity-table-wrap">
          <table class="affinity-table">
            <thead>
              <tr>
                <th>공격 \\ 아머</th>
                ${headerCols}
              </tr>
            </thead>
            <tbody>
              ${matrixRows}
            </tbody>
          </table>
        </div>
        <div class="affinity-legend-section">
          <div class="affinity-legend-title">공격 형태 분류 (6종)</div>
          <div class="affinity-legend-grid">${attackLegend}</div>
        </div>
        <div class="affinity-legend-section">
          <div class="affinity-legend-title">아머 형태 분류 (6종)</div>
          <div class="affinity-legend-grid">${armorLegend}</div>
        </div>
      </div>
    `;
  }

  private renderInventoryContent(state: GameState): void {
    const computed = this.engine.getHeroComputedStats();

    const quickKeys = ['5', '6', '7'] as const;
    const quickSlotsHtml = state.inventory.quickSlots
      .map((slot, idx) => {
        const qKey = quickKeys[idx];
        if (!slot.itemId || slot.charges <= 0) {
          return `
            <div class="equipped-slot-card">
              <span class="badge">소모품 [${qKey}]</span>
              <span class="desc-text">비어있음</span>
            </div>
          `;
        }
        const cfg = CONSUMABLE_MAP[slot.itemId];
        return `
          <div class="equipped-slot-card" style="border-color:${cfg.color}">
            <span class="badge">소모품 [${qKey}]</span>
            <div style="font-size:22px">${renderConsumableIcon(cfg.id, cfg.icon, 26)}</div>
            <strong style="font-size:12px">${cfg.name} x${slot.charges}</strong>
            ${cfg.attackStyle ? this.renderAttackStyleChip(cfg.attackStyle, true) : ''}
            <button class="btn sm danger" data-action="unequip-quickslot" data-slot="${idx}">보관함 이동</button>
          </div>
        `;
      })
      .join('');

    const equipSlotsHtml = state.inventory.equipmentSlots
      .map((eqId, idx) => {
        if (!eqId) {
          return `
            <div class="equipped-slot-card">
              <span class="badge">영웅 장비 ${idx + 1}</span>
              <span class="desc-text">비어있음</span>
            </div>
          `;
        }
        const eq = EQUIPMENT_MAP[eqId];
        const eqLv = this.engine.getEquipmentLevel(eqId);
        const sellDiamonds = this.engine.getEquipmentSellDiamonds(eqId);
        return `
          <div class="equipped-slot-card" style="border-color:${eq.color}">
            <div class="hud-group" style="gap:4px">
              <span class="badge">장비 ${idx + 1}</span>
              ${eq.isMythic ? '<span class="badge tier4">✨ 융합</span>' : `<span class="badge ${eqLv >= 2 ? 'eq-equipped-lv2' : 'eq-equipped-lv1'}">Lv.${eqLv}</span>`}
              ${eq.attackStyle ? this.renderAttackStyleChip(eq.attackStyle, true) : ''}
            </div>
            <div class="equip-card-icon">${renderEquipmentIcon(eq.id, 30)}</div>
            <strong style="font-size:12px">${eq.name}</strong>
            <div class="desc-text" style="font-size:10.5px">${getEquipmentDisplayDescription(eq, eqLv)}</div>
            <div class="stash-actions" style="justify-content:center">
              <button class="btn sm danger" data-action="unequip-gear" data-slot="${idx}">해제</button>
              <button class="btn sm primary diamond-buy-btn" data-action="sell-equipped-equip" data-slot="${idx}" title="💎 ${sellDiamonds} 다이아몬드로 판매">💎 +${sellDiamonds} 판매</button>
            </div>
          </div>
        `;
      })
      .join('');

    const stashedConsumables = CONSUMABLE_LIST.filter(
      (c) => (state.inventory.stashConsumables[c.id] ?? 0) > 0,
    );
    const consumableStashHtml =
      stashedConsumables.length > 0
        ? stashedConsumables
            .map((cfg) => {
              const qty = state.inventory.stashConsumables[cfg.id];
              return `
                <div class="stash-row">
                  <div class="stash-row-head">
                    <span style="color:${cfg.color}">${renderConsumableIcon(cfg.id, cfg.icon, 18)} ${cfg.name} ${cfg.attackStyle ? this.renderAttackStyleChip(cfg.attackStyle, true) : ''}</span>
                    <span class="badge">보유 x${qty}</span>
                  </div>
                  <div class="desc-text">${cfg.description}</div>
                  <div class="stash-actions">
                    <button class="btn sm" data-action="equip-consumable" data-item-id="${cfg.id}" data-slot="0">5 슬롯 장착</button>
                    <button class="btn sm" data-action="equip-consumable" data-item-id="${cfg.id}" data-slot="1">6 슬롯 장착</button>
                    <button class="btn sm" data-action="equip-consumable" data-item-id="${cfg.id}" data-slot="2">7 슬롯 장착</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="desc-text">보관 중인 소모품이 없습니다. 상점이나 4웨이브 보상으로 획득하세요!</div>`;

    const equipmentStashHtml =
      state.inventory.stashEquipment.length > 0
        ? state.inventory.stashEquipment
            .map((eqId, stashIndex) => {
              const eq = EQUIPMENT_MAP[eqId];
              const eqLv = this.engine.getEquipmentLevel(eqId);
              const sellDiamonds = this.engine.getEquipmentSellDiamonds(eqId);
              return `
                <div class="stash-row">
                  <div class="stash-row-head">
                    <span style="color:${eq.color}">${renderEquipmentIcon(eq.id, 18)} ${eq.name} ${eq.attackStyle ? this.renderAttackStyleChip(eq.attackStyle, true) : ''}</span>
                    ${eq.isMythic ? '<span class="badge tier4">✨ 융합</span>' : `<span class="badge ${eqLv >= 2 ? 'eq-stash-lv2' : 'eq-stash-lv1'}">Lv.${eqLv}</span>`}
                  </div>
                  <div class="desc-text">${getEquipmentDisplayDescription(eq, eqLv)}</div>
                  <div class="stash-actions">
                    <button class="btn sm primary" data-action="equip-gear" data-stash-index="${stashIndex}">장착</button>
                    <button class="btn sm primary diamond-buy-btn" data-action="sell-stash-equip" data-stash-index="${stashIndex}" title="💎 ${sellDiamonds} 다이아몬드로 판매">💎 +${sellDiamonds} 판매</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="desc-text">보관 중인 영웅 장비가 없습니다. 보스 처치, 4웨이브 보상 또는 상점에서 장비를 획득하세요!</div>`;

    const heroStyleMeta = state.hero
      ? ATTACK_STYLE_META[HERO_MAP[state.hero.configId].stats.attackStyle]
      : null;
    const statSummary = computed
      ? `<div class="desc-text">현재 영웅 실시간 스탯: ${heroStyleMeta ? `<strong style="color:${heroStyleMeta.color}">공격유형 ${heroStyleMeta.icon}${heroStyleMeta.label}</strong> · ` : ''}<strong>최대 HP ${computed.maxHp}</strong> · <strong>공격력 ${computed.damage}</strong> · <strong>사거리 ${computed.attackRange}</strong> · <strong>공격주기 ${computed.attackInterval.toFixed(2)}s</strong> · <strong>이속 ${computed.moveSpeed}</strong> · <strong>물방 ${Math.round(computed.armor * 100)}%</strong> · <strong>마저 ${Math.round(computed.magicResist * 100)}%</strong> · <strong>치명타 ${Math.round(computed.critChance * 100)}%</strong>${computed.dodgeChance > 0 ? ` · <strong style="color:#86efac">회피 ${Math.round(computed.dodgeChance * 100)}%</strong>` : ''} · <strong>흡혈 ${Math.round(computed.lifestealPct * 100)}%</strong> · <strong>쿨감 ${Math.round((1 - computed.skillCooldownMult) * 100)}%</strong>${computed.xpGainMult > 1 ? ` · <strong style="color:#34d399">EXP +${Math.round((computed.xpGainMult - 1) * 100)}%</strong>` : ''}</div>`
      : '';

    const fusionRowsHtml = EQUIPMENT_FAMILY_META.map((meta) => {
      const family = meta.id;
      const members = BASE_EQUIPMENT_LIST.filter((e) => e.family === family);
      const mythic = FUSION_EQUIPMENT_LIST.find((e) => e.family === family);
      const lv2Count = members.filter((m) => this.engine.getEquipmentLevel(m.id) >= 2).length;
      const mythicOwned = mythic
        ? state.inventory.equipmentSlots.includes(mythic.id) ||
          state.inventory.stashEquipment.includes(mythic.id)
        : false;
      const canFuse = this.engine.canFuseFamily(family);
      const memberTags = members
        .map((m) => {
          const lv = this.engine.getEquipmentLevel(m.id);
          const ready = lv >= 2;
          const color = ready ? m.color : lv === 1 ? '#fde68a' : '#94a3b8';
          const lvLabel = lv >= 2 ? ' Lv.2' : lv === 1 ? ' Lv.1' : '';
          return `<span style="opacity:${lv > 0 ? '1' : '0.4'};color:${color}">${renderEquipmentIcon(m.id, 14)}${m.shortLabel}${lvLabel}</span>`;
        })
        .join(' · ');

      return `
        <div class="stash-row${mythicOwned ? ' fused-row' : ''}">
          <div class="stash-row-head">
            <span style="color:#e2e8f0">${meta.icon} ${meta.name} (${lv2Count}/${members.length} Lv.2)</span>
            ${
              mythicOwned
                ? `<span class="badge" style="color:#fde047">✨ ${mythic?.name} 보유중</span>`
                : `<button class="btn primary" data-action="fuse-family" data-family-id="${family}" ${canFuse ? '' : 'disabled'}>✨ 장비 융합</button>`
            }
          </div>
          <div class="desc-text" style="margin-top:4px">${memberTags}</div>
          ${mythic ? `<div class="desc-text" style="margin-top:3px;color:#fde68a">융합: ${renderEquipmentIcon(mythic.id, 15)} ${mythic.name} — ${mythic.description}</div>` : ''}
        </div>
      `;
    }).join('');

    this.overlayModalEl.innerHTML = `
      <div class="overlay-modal">
        <div class="modal-top-bar">
          <h2>🎒 아이템 보관함 & 장비 장착</h2>
          <div class="hud-group">
            <button class="btn" data-action="switch-overlay" data-overlay="affinity">⚔️ 상성표</button>
            <button class="btn shop-btn" data-action="switch-overlay" data-overlay="shop">🛒 상점으로 이동 (💎 ${this.formatCompactDiamonds(state.diamonds)})</button>
            <button class="btn" data-action="close-overlay">닫기 (ESC)</button>
          </div>
        </div>
        ${statSummary}
        <div class="inv-columns">
          <div class="inv-box">
            <h3>⚡ 장착된 전장 소모품 (단축키 5 / 6 / 7)</h3>
            <div class="equipped-row cols-3">${quickSlotsHtml}</div>
            <h3>📦 소모품 임시 보관함</h3>
            <div class="stash-list">${consumableStashHtml}</div>
          </div>
          <div class="inv-box">
            <h3>👑 장착된 영웅 패시브 장비 (4슬롯)</h3>
            <div class="equipped-row cols-2">${equipSlotsHtml}</div>
            <h3>🗡️ 영웅 장비 임시 보관함</h3>
            <div class="stash-list">${equipmentStashHtml}</div>
            <h3>✨ 계열별 융합 장비 합성 (4종 수집 시 합성)</h3>
            <div class="stash-list">${fusionRowsHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderShopContent(state: GameState): void {
    const isMaster = state.playerId === MASTER_PLAYER_ID;
    const playerLabel = state.playerId ? `🪪 ${this.escapeHtml(state.playerId)}` : '🪪 비회원';
    const walletPillHtml = `
      <div class="shop-wallet-pill">
        <span>${playerLabel}</span>
        ${isMaster ? '<span class="badge master">MASTER</span>' : ''}
        <strong style="color:#7dd3fc">💎 ${state.diamonds.toLocaleString()}</strong>
      </div>
    `;

    const fusedFamilies = new Set<EquipmentFamilyId>();
    for (const mythic of FUSION_EQUIPMENT_LIST) {
      if (
        state.inventory.equipmentSlots.includes(mythic.id) ||
        state.inventory.stashEquipment.includes(mythic.id)
      ) {
        fusedFamilies.add(mythic.family);
      }
    }
    const readyFuseFamilies = EQUIPMENT_FAMILY_META.filter((meta) =>
      this.engine.canFuseFamily(meta.id),
    );

    const towerStatCards = ROGUELITE_CARDS.filter((c) => c.category === 'stat_boost');
    const appliedCardStacks = state.modifiers.appliedCards.reduce((sum, c) => sum + c.count, 0);
    const boxCost = SHOP_CONFIG.randomEquipmentBoxCost;
    const canAffordBox = state.diamonds >= boxCost;
    const tabsHtml = `
      <div class="shop-tabs">
        <button class="shop-tab-btn ${this.shopTab === 'consumables' ? 'active' : ''}" data-action="shop-tab" data-tab="consumables">
          ⚡ 전술 소모품 (${CONSUMABLE_LIST.length}종)
        </button>
        <button class="shop-tab-btn ${this.shopTab === 'equipment' ? 'active' : ''}" data-action="shop-tab" data-tab="equipment">
          👑 영웅 장비 (${BASE_EQUIPMENT_LIST.length}종)
        </button>
        <button class="shop-tab-btn fusion-tab ${this.shopTab === 'fusion' ? 'active' : ''}${readyFuseFamilies.length > 0 ? ' ready' : ''}" data-action="shop-tab" data-tab="fusion">
          ✨ 장비 융합 (${FUSION_EQUIPMENT_LIST.length}종)${readyFuseFamilies.length > 0 ? ` · ⚡${readyFuseFamilies.length}` : ''}
        </button>
        <button class="shop-tab-btn tower-cards-tab ${this.shopTab === 'tower_cards' ? 'active' : ''}" data-action="shop-tab" data-tab="tower_cards">
          🏰 타워 카드 (${towerStatCards.length}종)${appliedCardStacks > 0 ? ` · ${appliedCardStacks}` : ''}
        </button>
        <button class="shop-gacha-btn" data-action="buy-equip-box" ${canAffordBox ? '' : 'disabled'} title="${BASE_EQUIPMENT_LIST.length}종 중 무작위 1종 즉시 획득">
          🎁 무작위 장비 뽑기 · 💎 ${boxCost}
        </button>
      </div>
    `;

    let bodyHtml = '';
    if (this.shopTab === 'consumables') {
      const quickKeys = ['5', '6', '7'] as const;
      const quickSlotBarHtml = `
        <div class="shop-consumable-slots">
          <div class="shop-consumable-slots-head">⚡ 장착 중인 전장 소모품 (단축키 5 / 6 / 7)</div>
          <div class="shop-consumable-slots-row">
            ${state.inventory.quickSlots
              .map((slot, idx) => {
                const qKey = quickKeys[idx];
                if (!slot.itemId || slot.charges <= 0) {
                  return `
                    <div class="shop-quickslot-pill empty">
                      <span class="badge">[${qKey}]</span>
                      <span class="desc-text">비어있음</span>
                    </div>
                  `;
                }
                const sCfg = CONSUMABLE_MAP[slot.itemId];
                return `
                  <div class="shop-quickslot-pill" style="border-color:${sCfg.color}">
                    <span class="badge">[${qKey}]</span>
                    <span class="shop-quickslot-name" style="color:${sCfg.color}">${renderConsumableIcon(sCfg.id, sCfg.icon, 16)} ${sCfg.shortLabel} <strong>x${slot.charges}</strong></span>
                    <button class="btn sm shop-quickslot-unequip" data-action="unequip-quickslot" data-slot="${idx}" title="보관함으로 해제">해제</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;

      const consumablesHtml = CONSUMABLE_LIST.map((cfg) => {
        const canAfford = state.diamonds >= cfg.shopCost;
        const ownedStash = state.inventory.stashConsumables[cfg.id] ?? 0;
        const equippedSlotIdx = state.inventory.quickSlots.findIndex(
          (s) => s.itemId === cfg.id && s.charges > 0,
        );
        const equippedQty = state.inventory.quickSlots
          .filter((s) => s.itemId === cfg.id && s.charges > 0)
          .reduce((sum, s) => sum + s.charges, 0);
        const totalOwned = equippedQty + ownedStash;
        const sellPrice = this.engine.getConsumableSellDiamonds(cfg.id);
        const ownedLabel =
          equippedQty > 0 && ownedStash > 0
            ? `[${quickKeys[equippedSlotIdx]}] 장착${equippedQty}·보관${ownedStash}`
            : equippedQty > 0
              ? `[${quickKeys[equippedSlotIdx]}] 장착 ${equippedQty}`
              : ownedStash > 0
                ? `보관 ${ownedStash}`
                : '0';
        const modeLabel = cfg.targetMode === 'instant' ? '⚡즉시' : '🎯지정';
        const slotEquipRowHtml =
          ownedStash > 0
            ? `
              <div class="shop-slot-equip-row" title="보관 중인 소모품을 5/6/7 슬롯에 장착">
                ${([0, 1, 2] as const)
                  .map((sIdx) => {
                    const isSame = state.inventory.quickSlots[sIdx].itemId === cfg.id && state.inventory.quickSlots[sIdx].charges > 0;
                    return `<button class="btn sm shop-slot-btn${isSame ? ' same' : ''}" data-action="equip-consumable" data-item-id="${cfg.id}" data-slot="${sIdx}" title="${quickKeys[sIdx]}번 슬롯에 장착">${quickKeys[sIdx]}장착</button>`;
                  })
                  .join('')}
              </div>
            `
            : '';
        const unequipBtnHtml =
          equippedSlotIdx >= 0
            ? `<button class="btn sm shop-equip-btn equipped" data-action="unequip-quickslot" data-slot="${equippedSlotIdx}" title="[${quickKeys[equippedSlotIdx]}] 슬롯에서 보관함으로 해제">해제</button>`
            : '';
        return `
          <div class="shop-item-card">
            <div class="shop-item-info">
              <div class="stash-row-head">
                <span class="shop-item-title" style="color:${cfg.color}">${renderConsumableIcon(cfg.id, cfg.icon, 20)} ${cfg.name} ${cfg.attackStyle ? this.renderAttackStyleChip(cfg.attackStyle, true) : ''}</span>
                <span class="badge ${totalOwned > 0 ? 'rare' : ''}">${ownedLabel}</span>
              </div>
              <div class="shop-item-meta">${modeLabel} · CD ${cfg.cooldown}s · ${cfg.shopOnly ? '상점 전용' : `웨이브 보급 x${cfg.rewardQty ?? 3}`}</div>
              <div class="desc-text shop-item-desc">${cfg.description}</div>
              ${slotEquipRowHtml}
            </div>
            <div class="shop-card-actions">
              <button class="btn primary diamond-buy-btn" data-action="buy-consumable" data-item-id="${cfg.id}" ${canAfford ? '' : 'disabled'} title="💎 ${cfg.shopCost} 구매">
                <span>💎 ${cfg.shopCost}</span>
                <span class="buy-sub">구매</span>
              </button>
              ${unequipBtnHtml}
              <button class="btn primary diamond-sell-btn" data-action="sell-consumable" data-item-id="${cfg.id}" ${totalOwned > 0 ? '' : 'disabled'} title="💎 +${sellPrice} 판매">
                <span>+${sellPrice}💎</span>
                <span class="buy-sub">판매</span>
              </button>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        ${quickSlotBarHtml}
        <div class="shop-grid">${consumablesHtml}</div>
      `;
    } else if (this.shopTab === 'equipment') {
      const hasEmptySlot = state.inventory.equipmentSlots.some((s) => s === null);

      const filterChips = [
        `<button class="shop-filter-chip ${this.shopFamilyFilter === 'all' ? 'active' : ''}" data-action="shop-family" data-family="all">전체 (${BASE_EQUIPMENT_LIST.length})${fusedFamilies.size > 0 ? ` · ✨${fusedFamilies.size}` : ''}</button>`,
        ...EQUIPMENT_FAMILY_META.map((meta) => {
          const members = BASE_EQUIPMENT_LIST.filter((e) => e.family === meta.id);
          const ownedCount = members.filter(
            (m) =>
              state.inventory.equipmentSlots.includes(m.id) ||
              state.inventory.stashEquipment.includes(m.id),
          ).length;
          const isFused = fusedFamilies.has(meta.id);
          const isReady = !isFused && ownedCount >= members.length;
          const chipCls = [
            'shop-filter-chip',
            this.shopFamilyFilter === meta.id ? 'active' : '',
            isFused ? 'fused' : isReady ? 'ready' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const badge = isReady ? ' · ⚡가능' : '';
          return `<button class="${chipCls}" data-action="shop-family" data-family="${meta.id}">${meta.icon} ${meta.name}(${ownedCount}/${members.length})${badge}</button>`;
        }),
      ].join('');

      const visibleEquipment =
        this.shopFamilyFilter === 'all'
          ? BASE_EQUIPMENT_LIST
          : BASE_EQUIPMENT_LIST.filter((e) => e.family === this.shopFamilyFilter);

      const familyMetaMap = Object.fromEntries(
        EQUIPMENT_FAMILY_META.map((m) => [m.id, m]),
      ) as Record<EquipmentFamilyId, (typeof EQUIPMENT_FAMILY_META)[number]>;

      const visibleFusedMythics = FUSION_EQUIPMENT_LIST.filter((eq) => {
        if (this.shopFamilyFilter !== 'all' && eq.family !== this.shopFamilyFilter) return false;
        return fusedFamilies.has(eq.family);
      });

      const quickFuseTargets =
        this.shopFamilyFilter === 'all'
          ? readyFuseFamilies
          : readyFuseFamilies.filter((m) => m.id === this.shopFamilyFilter);

      const quickFuseBarHtml =
        quickFuseTargets.length > 0
          ? `
            <div class="shop-ready-fuse-bar">
              <span class="shop-ready-fuse-label">⚡ 융합 가능 (${quickFuseTargets.length}종)</span>
              <div class="shop-ready-fuse-btns">
                ${quickFuseTargets
                  .map((meta) => {
                    const mythic = FUSION_EQUIPMENT_LIST.find((e) => e.family === meta.id);
                    return `<button class="btn primary sm shop-fuse-action-btn" data-action="fuse-family" data-family-id="${meta.id}">✨ ${meta.name} → ${mythic ? renderEquipmentIcon(mythic.id, 15) : ''} ${mythic?.name ?? '융합'}</button>`;
                  })
                  .join('')}
              </div>
            </div>
          `
          : '';

      const fusedSectionHtml =
        visibleFusedMythics.length > 0
          ? `
            <div class="shop-fused-section">
              <div class="shop-fused-header">✨ 융합 장비 (${visibleFusedMythics.length})</div>
              <div class="shop-grid shop-grid-equip">
                ${visibleFusedMythics
                  .map((eq) => {
                    const meta = familyMetaMap[eq.family];
                    const inSlot = state.inventory.equipmentSlots.includes(eq.id);
                    const stashCount = state.inventory.stashEquipment.filter((id) => id === eq.id).length;
                    const sellPrice = this.engine.getEquipmentSellDiamonds(eq.id);
                    const statusBadge = inSlot
                      ? `<span class="badge tier4">장착중</span>`
                      : `<span class="badge epic">보관 ${stashCount}</span>`;
                    const equipBtnHtml = inSlot
                      ? `<button class="btn sm shop-equip-btn equipped" data-action="unequip-equip-id" data-item-id="${eq.id}" title="장착 해제">해제</button>`
                      : `<button class="btn sm shop-equip-btn" data-action="equip-equip-id" data-item-id="${eq.id}" ${hasEmptySlot ? '' : 'disabled'} title="${hasEmptySlot ? '빈 슬롯에 장착' : '슬롯 가득 참 (4/4)'}">장착</button>`;
                    return `
                      <div class="shop-item-card compact-equip fused-card">
                        <div class="shop-item-info">
                          <div class="stash-row-head">
                            <span class="shop-item-title" style="color:${eq.color}">${renderEquipmentIcon(eq.id, 18)} ${eq.name} ${eq.attackStyle ? this.renderAttackStyleChip(eq.attackStyle, true) : ''}</span>
                            ${statusBadge}
                          </div>
                          <div class="shop-item-meta">${meta.icon} ${meta.name}</div>
                          <div class="desc-text shop-item-desc">${eq.description}</div>
                        </div>
                        <div class="shop-card-actions">
                          ${equipBtnHtml}
                          <button class="btn primary diamond-sell-btn" data-action="sell-equip-id" data-item-id="${eq.id}" title="💎 +${sellPrice} 판매">
                            <span>+${sellPrice}💎</span>
                            <span class="buy-sub">판매</span>
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
          : '';

      const equipmentCardsHtml = visibleEquipment
        .map((eq) => {
          const meta = familyMetaMap[eq.family];
          const isFamilyFused = fusedFamilies.has(eq.family);
          const inSlot = state.inventory.equipmentSlots.includes(eq.id);
          const stashCount = state.inventory.stashEquipment.filter((id) => id === eq.id).length;
          const eqLv = this.engine.getEquipmentLevel(eq.id);
          const isMaxLv = eqLv >= 2;
          const canAfford = state.diamonds >= eq.shopCost;
          const canSell = inSlot || stashCount > 0;
          const sellPrice = this.engine.getEquipmentSellDiamonds(eq.id);
          const sellTitle = `💎 +${sellPrice} 판매`;
          const statusBadge = inSlot
            ? `<span class="badge ${isMaxLv ? 'eq-equipped-lv2' : 'eq-equipped-lv1'}">장착중 · Lv.${eqLv}</span>`
            : stashCount > 0
              ? `<span class="badge ${isMaxLv ? 'eq-stash-lv2' : 'eq-stash-lv1'}">보관 · Lv.${eqLv}</span>`
              : '';
          const equipBtnHtml = inSlot
            ? `<button class="btn sm shop-equip-btn equipped" data-action="unequip-equip-id" data-item-id="${eq.id}" title="장착 해제">해제</button>`
            : `<button class="btn sm shop-equip-btn" data-action="equip-equip-id" data-item-id="${eq.id}" ${stashCount > 0 && hasEmptySlot ? '' : 'disabled'} title="${stashCount <= 0 ? '보유 필요' : hasEmptySlot ? '빈 슬롯에 장착' : '슬롯 가득 참 (4/4)'}">장착</button>`;
          const buyBtnHtml = isMaxLv
            ? `<button class="btn primary diamond-buy-btn" data-action="buy-equip" data-item-id="${eq.id}" disabled title="최대 레벨(Lv.2) 도달">
                <span>MAX</span>
                <span class="buy-sub">Lv.2</span>
              </button>`
            : `<button class="btn primary diamond-buy-btn" data-action="buy-equip" data-item-id="${eq.id}" ${canAfford ? '' : 'disabled'} title="💎 ${eq.shopCost} ${eqLv === 1 ? 'Lv.2 강화' : '구매'}">
                <span>💎 ${eq.shopCost}</span>
                <span class="buy-sub">${eqLv === 1 ? 'Lv.2 강화' : '구매'}</span>
              </button>`;

          return `
            <div class="shop-item-card compact-equip${isFamilyFused ? ' fused-family-card' : ''}">
              <div class="shop-item-info">
                <div class="stash-row-head">
                  <span class="shop-item-title" style="color:${eq.color}">${renderEquipmentIcon(eq.id, 18)} ${eq.name} ${eq.attackStyle ? this.renderAttackStyleChip(eq.attackStyle, true) : ''}</span>
                  ${statusBadge}
                </div>
                <div class="shop-item-meta">${meta.icon} ${meta.name}${isMaxLv ? ' · <strong style="color:#fde047">Lv.2</strong>' : ''}</div>
                <div class="desc-text shop-item-desc">${getEquipmentDisplayDescription(eq, eqLv)}</div>
              </div>
              <div class="shop-card-actions">
                ${equipBtnHtml}
                ${buyBtnHtml}
                <button class="btn primary diamond-sell-btn" data-action="sell-equip-id" data-item-id="${eq.id}" ${canSell ? '' : 'disabled'} title="${sellTitle}">
                  <span>+${sellPrice}💎</span>
                  <span class="buy-sub">판매</span>
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="shop-family-filters">${filterChips}</div>
        ${quickFuseBarHtml}
        ${fusedSectionHtml}
        <div class="shop-grid shop-grid-equip">${equipmentCardsHtml}</div>
        <div class="shop-fusion-hint">
          <div class="desc-text" style="color:#fde68a">
            ✨ <strong>융합 장비(8종)</strong>는 계열별 4종을 모두 <strong>Lv.2</strong>로 강화하면 상점의 <strong>✨ 장비 융합</strong> 탭이나 <strong>보관함(Q)</strong>에서 즉시 합성할 수 있습니다.
          </div>
          <button class="btn sm" data-action="shop-tab" data-tab="fusion">✨ 융합 메뉴 열기</button>
        </div>
      `;
    } else if (this.shopTab === 'fusion') {
      const hasEmptySlot = state.inventory.equipmentSlots.some((s) => s === null);
      const fusionCardsHtml = EQUIPMENT_FAMILY_META.map((meta) => {
        const family = meta.id;
        const members = BASE_EQUIPMENT_LIST.filter((e) => e.family === family);
        const mythic = FUSION_EQUIPMENT_LIST.find((e) => e.family === family);
        const lv2Count = members.filter((m) => this.engine.getEquipmentLevel(m.id) >= 2).length;
        const mythicOwned = mythic
          ? state.inventory.equipmentSlots.includes(mythic.id) ||
            state.inventory.stashEquipment.includes(mythic.id)
          : false;
        const mythicEquipped = mythic ? state.inventory.equipmentSlots.includes(mythic.id) : false;
        const canFuse = this.engine.canFuseFamily(family);

        const memberPillsHtml = members
          .map((m) => {
            const lv = this.engine.getEquipmentLevel(m.id);
            const isMax = lv >= 2;
            const canBuy = !isMax && !mythicOwned && state.diamonds >= m.shopCost;
            const pillTitle = lv === 1 ? `${m.name} Lv.2 강화 (💎 ${m.shopCost})` : `${m.name} (💎 ${m.shopCost}) 구매`;
            return `
              <div class="shop-fuse-mat${isMax ? ' owned' : ''}">
                <span class="shop-fuse-mat-name" style="color:${isMax ? m.color : lv === 1 ? '#fde68a' : '#94a3b8'}">${isMax ? '✓ ' : ''}${renderEquipmentIcon(m.id, 14)}${m.shortLabel}${lv > 0 ? ` Lv.${lv}` : ''}</span>
                ${
                  !isMax && !mythicOwned
                    ? `<button class="btn sm shop-fuse-mat-buy" data-action="buy-equip" data-item-id="${m.id}" ${canBuy ? '' : 'disabled'} title="${pillTitle}">${lv === 1 ? '▲' : ''}💎${m.shopCost}</button>`
                    : ''
                }
              </div>
            `;
          })
          .join('');

        let actionHtml = '';
        if (mythicOwned && mythic) {
          const sellPrice = this.engine.getEquipmentSellDiamonds(mythic.id);
          actionHtml = `
            <div class="shop-card-actions">
              ${
                mythicEquipped
                  ? `<button class="btn sm shop-equip-btn equipped" data-action="unequip-equip-id" data-item-id="${mythic.id}">해제</button>`
                  : `<button class="btn sm shop-equip-btn" data-action="equip-equip-id" data-item-id="${mythic.id}" ${hasEmptySlot ? '' : 'disabled'}>장착</button>`
              }
              <button class="btn primary diamond-sell-btn" data-action="sell-equip-id" data-item-id="${mythic.id}" title="💎 +${sellPrice} 판매">
                <span>+${sellPrice}💎</span>
                <span class="buy-sub">판매</span>
              </button>
            </div>
          `;
        } else {
          actionHtml = `
            <div class="shop-card-actions">
              <button class="btn primary shop-fuse-action-btn" data-action="fuse-family" data-family-id="${family}" ${canFuse ? '' : 'disabled'}>
                ✨ 융합하기
              </button>
            </div>
          `;
        }

        const cardCls = [
          'shop-item-card',
          'shop-fusion-card',
          mythicOwned ? 'fused-card' : canFuse ? 'ready-card' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <div class="${cardCls}">
            <div class="shop-item-info">
              <div class="stash-row-head">
                <span class="shop-item-title" style="color:${mythic?.color ?? '#fde047'}">
                  ${mythic ? `${renderEquipmentIcon(mythic.id, 18)} ${mythic.name}` : `${meta.icon} ${meta.name}`}
                  ${mythic?.attackStyle ? this.renderAttackStyleChip(mythic.attackStyle, true) : ''}
                </span>
                <span class="badge ${mythicOwned ? 'tier4' : canFuse ? 'rare' : ''}">
                  ${mythicOwned ? (mythicEquipped ? '장착중' : '보유중') : `${lv2Count}/${members.length} Lv.2`}
                </span>
              </div>
              <div class="shop-item-meta">${meta.icon} ${meta.name}</div>
              ${mythic ? `<div class="desc-text shop-item-desc">${mythic.description}</div>` : ''}
              <div class="shop-fuse-mats">${memberPillsHtml}</div>
            </div>
            ${actionHtml}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="shop-fusion-hint" style="margin-bottom:4px">
          <div class="desc-text" style="color:#fde68a">
            ✨ 각 계열의 <strong>기본 장비 4종을 모두 Lv.2</strong>로 강화하면 즉시 융합 장비로 합성할 수 있습니다. (보유 장비를 한 번 더 구매하면 Lv.2로 강화되며 기본 효과 ×1.35배!)
          </div>
        </div>
        <div class="shop-grid shop-grid-fusion">${fusionCardsHtml}</div>
      `;
    } else if (this.shopTab === 'tower_cards') {
      const m = state.modifiers;
      const rarityLabelMap: Record<string, string> = {
        common: '일반',
        rare: '희귀',
        epic: '영웅',
        legendary: '전설',
      };
      const rarityBadgeMap: Record<string, string> = {
        common: '',
        rare: 'rare',
        epic: 'epic',
        legendary: 'tier4',
      };
      const towerCardsHtml = towerStatCards
        .map((card) => {
          const applied = m.appliedCards.find((r) => r.id === card.id);
          const count = applied?.count ?? 0;
          let liveValue = '';
          let capped = false;
          switch (card.effectKey) {
            case 'towerDamageMult':
              liveValue = `현재 누적: +${Math.round((m.towerDamageMult - 1) * 100)}%`;
              break;
            case 'towerAttackSpeedMult':
              liveValue = `현재 누적: +${Math.round((m.towerAttackSpeedMult - 1) * 100)}%`;
              break;
            case 'goldGainMult':
              liveValue = `현재 누적: +${Math.round((m.goldGainMult - 1) * 100)}%`;
              break;
            case 'archerRangeMult':
              liveValue = `현재 누적: 궁수 사거리 +${Math.round((m.archerRangeMult - 1) * 100)}%`;
              break;
            case 'barracksRespawnMult':
              capped = m.barracksRespawnMult <= 0.301;
              liveValue = `현재 누적: 부활 시간 -${Math.round((1 - m.barracksRespawnMult) * 100)}% (최대 -70%)`;
              break;
            case 't4EvolutionDiscount':
              capped = m.t4EvolutionDiscount >= 0.599;
              liveValue = `현재 누적: 전직·OC 비용 -${Math.round(m.t4EvolutionDiscount * 100)}% (최대 -60%)`;
              break;
            case 'mageDamageMult':
              liveValue = `현재 누적: 마법사 공격력 +${Math.round((m.mageDamageMult - 1) * 100)}%`;
              break;
            case 'artillerySplashMult':
              liveValue = `현재 누적: 포병 범위·전이거리 +${Math.round((m.artillerySplashMult - 1) * 100)}%`;
              break;
          }
          const statusBadge = capped
            ? `<span class="badge tier4">상한 도달 · x${count}</span>`
            : count > 0
              ? `<span class="badge eq-equipped-lv1">적용중 · x${count}</span>`
              : `<span class="badge">미적용</span>`;
          const rarityCls = rarityBadgeMap[card.rarity] ?? '';
          const rarityLabel = rarityLabelMap[card.rarity] ?? card.rarity;
          return `
            <div class="shop-item-card compact-equip${count > 0 ? ' fused-family-card' : ''}">
              <div class="shop-item-info">
                <div class="stash-row-head">
                  <span class="shop-item-title">${card.icon ?? '🏰'} ${card.title}</span>
                  ${statusBadge}
                </div>
                <div class="shop-item-meta">
                  <span class="badge ${rarityCls}">${rarityLabel}</span>
                  ${liveValue ? `<span style="color:#7dd3fc;margin-left:6px;font-weight:700">${liveValue}</span>` : ''}
                </div>
                <div class="desc-text shop-item-desc">${card.description}</div>
              </div>
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="shop-fusion-hint" style="margin-bottom:4px">
          <div class="desc-text" style="color:#fde68a">
            🏰 <strong>타워 카드(${towerStatCards.length}종)</strong>는 4웨이브 돌파 보상에서 획득해 영구 누적 적용됩니다. (총 누적 <strong>${appliedCardStacks}회</strong>)
          </div>
        </div>
        <div class="shop-grid shop-grid-fusion">${towerCardsHtml}</div>
      `;
    }

    this.overlayModalEl.innerHTML = `
      <div class="overlay-modal shop-modal">
        <div class="modal-top-bar">
          <h2>💎 다이아몬드 아이템 상점 (구매 · 판매)</h2>
          <div class="hud-group">
            ${walletPillHtml}
            <button class="btn" data-action="switch-overlay" data-overlay="affinity">⚔️ 상성표</button>
            <button class="btn" data-action="switch-overlay" data-overlay="inventory">🎒 보관함</button>
            <button class="btn" data-action="close-overlay">닫기 (ESC)</button>
          </div>
        </div>
        ${tabsHtml}
        ${bodyHtml}
      </div>
    `;
  }

  // ==================== 5-WAVE ROGUELITE REWARD MODAL ====================

  private clearRewardAutoSelectTimer(): void {
    if (this.rewardAutoSelectTimer !== null) {
      window.clearTimeout(this.rewardAutoSelectTimer);
      this.rewardAutoSelectTimer = null;
    }
    if (this.rewardAutoSelectInterval !== null) {
      window.clearInterval(this.rewardAutoSelectInterval);
      this.rewardAutoSelectInterval = null;
    }
    this.rewardAutoSelectDeadline = 0;
    const countdownEl = this.rewardModalEl.querySelector<HTMLElement>(
      '#reward-auto-select-countdown',
    );
    if (countdownEl) countdownEl.textContent = '';
  }

  private updateRewardAutoSelectCountdown(): void {
    const countdownEl = this.rewardModalEl.querySelector<HTMLElement>(
      '#reward-auto-select-countdown',
    );
    if (!countdownEl) return;
    if (this.rewardAutoSelectDeadline <= 0) {
      countdownEl.textContent = '';
      return;
    }
    const secLeft = Math.max(1, Math.ceil((this.rewardAutoSelectDeadline - Date.now()) / 1000));
    countdownEl.textContent = `(${secLeft}초)`;
  }

  private startRewardAutoSelectTimer(): void {
    this.clearRewardAutoSelectTimer();
    const state = this.engine.getState();
    if (state.phase !== 'reward_select' || state.pendingRewardCards.length === 0) return;

    this.rewardAutoSelectDeadline = Date.now() + 5000;
    this.updateRewardAutoSelectCountdown();

    this.rewardAutoSelectInterval = window.setInterval(() => {
      this.updateRewardAutoSelectCountdown();
    }, 200);

    this.rewardAutoSelectTimer = window.setTimeout(() => {
      this.clearRewardAutoSelectTimer();
      const latest = this.engine.getState();
      if (latest.phase !== 'reward_select' || latest.pendingRewardCards.length === 0) return;
      const cards = latest.pendingRewardCards;
      const chosen = cards[Math.floor(Math.random() * cards.length)];
      this.engine.selectRewardCard(chosen.id);
    }, 5000);
  }

  private renderRewardModal(state: GameState): void {
    if (state.phase !== 'reward_select' || state.pendingRewardCards.length === 0) {
      this.lastRewardModalKey = '';
      this.clearRewardAutoSelectTimer();
      this.rewardModalEl.classList.add('hidden');
      return;
    }
    this.rewardModalEl.classList.remove('hidden');

    const modalKey = `${state.wave.currentWave}:${state.pendingRewardCards.map((c) => c.id).join(',')}`;
    if (modalKey === this.lastRewardModalKey) {
      return;
    }
    this.lastRewardModalKey = modalKey;

    const cardsHtml = state.pendingRewardCards
      .map((card) => {
        const isFixedCategory =
          card.category === 'random_stat_boost' ||
          card.category === 'random_consumable' ||
          card.category === 'random_equipment' ||
          card.category === 'diamonds';
        const categoryLabel =
          card.category === 'random_stat_boost'
            ? '타워 향상 · 랜덤'
            : card.category === 'random_consumable'
              ? '소모품 보급 · 랜덤'
              : card.category === 'random_equipment'
                ? '영웅 장비 · 랜덤'
                : card.category === 'diamonds'
                  ? `다이아 · ${card.minDiamonds ?? 250}~${card.maxDiamonds ?? 600}`
                  : card.category === 'stat_boost'
                    ? '영구 패시브 강화'
                    : card.category === 'consumable'
                      ? '전장 소모품 보급'
                      : '영웅 유물 지급';
        const extraClass =
          card.category === 'random_stat_boost'
            ? 'reward-cat-tower'
            : card.category === 'random_consumable'
              ? 'reward-cat-consumable'
              : card.category === 'random_equipment' || card.category === 'diamonds'
                ? 'reward-cat-diamond'
                : '';
        const rarityClass = card.rarity;
        const badgeText = isFixedCategory
          ? categoryLabel
          : `${categoryLabel} · ${card.rarity.toUpperCase()}`;
        return `
          <button class="reward-card ${rarityClass} ${extraClass}" data-reward-card-id="${card.id}">
            <span class="badge ${rarityClass}">${badgeText}</span>
            <div class="reward-card-icon">${card.icon ?? '✨'}</div>
            <div class="reward-card-title">${card.title}</div>
            <div class="desc-text" style="color:#cbd5e1">${card.description}</div>
          </button>
        `;
      })
      .join('');

    this.rewardModalEl.innerHTML = `
      <div class="overlay-modal narrow">
        <div class="modal-header">
          <h1>🏆 WAVE ${state.wave.currentWave} 돌파 보상 선택</h1>
          <p>게임이 일시정지되었습니다. 3개 보상 분야 중 1개를 선택하면 해당 분야 내에서 무작위 보상이 즉시 지급됩니다.</p>
        </div>
        <div class="reward-auto-select-row">
          <label class="reward-auto-select-label">
            <input type="checkbox" id="reward-auto-select-checkbox" ${this.rewardAutoSelectEnabled ? 'checked' : ''} />
            <span>5초 후 자동 선택</span>
            <span id="reward-auto-select-countdown" class="reward-auto-countdown"></span>
          </label>
        </div>
        <div class="reward-cards-grid">${cardsHtml}</div>
      </div>
    `;

    if (this.rewardAutoSelectEnabled) {
      this.startRewardAutoSelectTimer();
    } else {
      this.clearRewardAutoSelectTimer();
    }
  }

  private stopHeroPreview(): void {
    if (this.heroPreviewRafId !== null) {
      cancelAnimationFrame(this.heroPreviewRafId);
      this.heroPreviewRafId = null;
    }
  }

  private getPreviewRig(heroId: HeroId): WarlockRigRenderer | AlchemistRigRenderer | HorusRigRenderer | GokuRigRenderer | null {
    if (heroId === 'warlock') return this.warlockRig;
    if (heroId === 'alchemist') return this.alchemistRig;
    if (heroId === 'horus') return this.horusRig;
    if (heroId === 'goku') return this.gokuRig;
    return null;
  }

  private startHeroPreview(heroId: HeroId): void {
    this.stopHeroPreview();
    const rig = this.getPreviewRig(heroId);
    if (!rig) return;
    const canvas = this.heroModalEl.querySelector<HTMLCanvasElement>('#hero-detail-rig-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = heroId === 'goku' ? 5.2 : heroId === 'horus' ? 5.0 : heroId === 'warlock' ? 5.0 : 5.5;
    const footY = heroId === 'goku' ? 378 : heroId === 'horus' ? 374 : 376;
    const startMs = performance.now();

    const frame = (now: number) => {
      if (!canvas.isConnected) {
        this.heroPreviewRafId = null;
        return;
      }
      const t = (now - startMs) / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Soft ground pedestal shadow for 3D grounding
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(canvas.width / 2, footY + 46, 78, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (rig.isReady()) {
        ctx.save();
        ctx.translate(canvas.width / 2, footY);
        ctx.scale(scale, scale);
        if (heroId === 'goku') {
          this.gokuRig.draw(ctx, 'idle', t, 0, false, 0, false);
        } else {
          rig.draw(ctx, 'idle', t, 0, false, 0);
        }
        ctx.restore();
      }
      this.heroPreviewRafId = requestAnimationFrame(frame);
    };
    this.heroPreviewRafId = requestAnimationFrame(frame);
  }

  private renderHeroModal(state: GameState): void {
    if (state.phase !== 'hero_select') {
      this.stopHeroPreview();
      this.heroModalEl.classList.add('hidden');
      return;
    }
    this.heroModalEl.classList.remove('hidden');

    const lobbyPortraitMap: Partial<Record<HeroId, { src: string; bg: string; border: string }>> = {
      baldur: {
        src: 'assets/hero_tank.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e3a8a, #0f172a)',
        border: '#facc15',
      },
      kai: {
        src: 'assets/hero_swordsman.png',
        bg: 'radial-gradient(circle at 50% 35%, #423318, #1a140b)',
        border: '#eab308',
      },
      sylvia: {
        src: 'assets/hero_archer.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e3a5f, #0f172a)',
        border: '#60a5fa',
      },
      ignis: {
        src: 'assets/hero_mage.png',
        bg: 'radial-gradient(circle at 50% 35%, #1e293b, #0c1526)',
        border: '#38bdf8',
      },
      vulcan: {
        src: 'assets/hero_pyromancer.png',
        bg: 'radial-gradient(circle at 50% 35%, #7c2d12, #1c0a04)',
        border: '#f97316',
      },
      thor: {
        src: 'assets/hero_thor.png',
        bg: 'radial-gradient(circle at 50% 35%, #0c4a6e, #0f172a)',
        border: '#38bdf8',
      },
      mordred: {
        src: 'assets/hero_mordred.png',
        bg: 'radial-gradient(circle at 50% 35%, #4c1d95, #0f0720)',
        border: '#4ade80',
      },
      terrak: {
        src: 'assets/hero_terrak.png',
        bg: 'radial-gradient(circle at 50% 35%, #581c87, #111827)',
        border: '#c084fc',
      },
      warlock: {
        src: 'assets/hero_warlock.png',
        bg: 'radial-gradient(circle at 50% 35%, #3b0764, #090d16)',
        border: '#34d399',
      },
      alchemist: {
        src: 'assets/hero_alchemist.png',
        bg: 'radial-gradient(circle at 50% 35%, #14532d, #0f172a)',
        border: '#4ade80',
      },
      horus: {
        src: 'assets/hero_horus.png',
        bg: 'radial-gradient(circle at 50% 35%, #78350f, #0f172a)',
        border: '#facc15',
      },
      goku: {
        src: 'assets/hero_goku.png',
        bg: 'radial-gradient(circle at 50% 35%, #0369a1, #090d16)',
        border: '#38bdf8',
      },
    };
    const skillHotkeys = ['2', '3', '4'] as const;
    const rosterHtml = HERO_LIST.map((hero) => {
      const selected = state.selectedHeroId === hero.id;
      const portrait = lobbyPortraitMap[hero.id];
      const s = hero.stats;
      const shortName = hero.name.split(' ')[0];
      const sm = ATTACK_STYLE_META[s.attackStyle];
      return `
        <div class="hero-roster-card ${selected ? 'selected' : ''}" data-hero-id="${hero.id}">
          <div class="hero-roster-portrait" style="background:${portrait ? portrait.bg : hero.color};border-color:${selected ? '#facc15' : portrait ? portrait.border : 'rgba(255,255,255,0.4)'}">
            ${portrait ? `<img src="${portrait.src}" alt="${hero.name}" class="hero-roster-img" />` : hero.roleLabel}
          </div>
          <div class="hero-roster-title">${hero.title}</div>
          <div class="hero-roster-name">${shortName}</div>
          <div class="hero-roster-mini">HP ${s.maxHp} · 공 ${s.damage}</div>
          <div class="hero-roster-style" style="color:${sm.color}">${sm.icon} ${sm.label}</div>
        </div>
      `;
    }).join('');

    const chosen = HERO_MAP[state.selectedHeroId];
    const chosenPortrait = lobbyPortraitMap[chosen.id];
    const cs = chosen.stats;
    const csStyleMeta = ATTACK_STYLE_META[cs.attackStyle];
    const dmgTypeLabel = cs.damageType === 'magic' ? '마법' : '물리';
    const dps = (cs.damage / cs.attackInterval).toFixed(1);
    const aps = (1 / cs.attackInterval).toFixed(2);
    const targetLabel = cs.targetDomain === 'both' ? '지상+공중' : '지상';

    const detailHtml = `
      <div class="hero-detail-showcase">
        <div class="hero-detail-left">
          <div class="hero-detail-head">
            <div class="hero-detail-portrait" style="background:${chosenPortrait ? chosenPortrait.bg : chosen.color};border-color:${chosenPortrait ? chosenPortrait.border : '#facc15'}">
              ${
                this.getPreviewRig(chosen.id)
                  ? `<canvas id="hero-detail-rig-canvas" width="392" height="448" class="hero-detail-rig-canvas"></canvas>`
                  : chosenPortrait
                    ? `<img src="${chosenPortrait.src}" alt="${chosen.name}" class="hero-detail-img" />`
                    : chosen.roleLabel
              }
            </div>
            <div class="hero-detail-identity">
              <div class="hero-identity-header">
                <div class="hero-identity-top">
                  <span class="hero-role-pill" style="background:${chosen.color}28;border-color:${chosen.color};color:${chosen.accentColor}">${chosen.roleLabel}</span>
                  ${this.renderAttackStyleChip(cs.attackStyle)}
                  <span class="hero-detail-title">${chosen.title}</span>
                </div>
                <div class="hero-detail-name">${chosen.name}</div>
              </div>
              <div class="stats-grid compact">
                <div class="stat-box"><span>체력 / 재생</span><strong>${cs.maxHp} (+${cs.hpRegenPerSec}/s)</strong></div>
                <div class="stat-box"><span>마나 / 재생</span><strong>${cs.maxMp ?? 160} (+${(cs.mpRegenPerSec ?? 6).toFixed(1)}/s)</strong></div>
                <div class="stat-box"><span>공격 (${dmgTypeLabel}·${csStyleMeta.label})</span><strong>${cs.damage} (DPS ${dps})</strong></div>
                <div class="stat-box"><span>공격 속도</span><strong>${cs.attackInterval.toFixed(2)}s (${aps}/s)</strong></div>
                <div class="stat-box"><span>물방 / 마저</span><strong>${Math.round(cs.armor * 100)}% / ${Math.round(cs.magicResist * 100)}%</strong></div>
                <div class="stat-box"><span>사거리 / 저지</span><strong>${cs.isMelee ? `근접(${cs.attackRange})` : cs.attackRange} · ${targetLabel} · ${cs.blockCapacity}명</strong></div>
              </div>
              ${this.renderAttackMatchupStrip(cs.attackStyle)}
            </div>
          </div>
        </div>
        <div class="hero-detail-skills">
          <div class="skill-item passive-highlight">
            <div class="build-option-top">
              <strong>[패시브] ${chosen.passive.name}</strong>
              <span class="badge passive-badge">PASSIVE</span>
            </div>
            <div class="desc-text">${chosen.passive.description}</div>
          </div>
          ${chosen.skills
            .map((sk, idx) => {
              const unlockLv = getHeroSkillUnlockLevel((idx + 1) as HeroSkillSlot);
              const skStyleTag =
                sk.damageType === 'true'
                  ? '고정 · '
                  : sk.attackStyle
                    ? `${ATTACK_STYLE_META[sk.attackStyle].icon}${ATTACK_STYLE_META[sk.attackStyle].label} · `
                    : '';
              return `
              <div class="skill-item">
                <div class="build-option-top">
                  <strong>[${skillHotkeys[idx]}] ${sk.name}</strong>
                  <span class="badge">${skStyleTag}Lv.${unlockLv} 해금 · 💧${sk.manaCost ?? 40} · CD ${sk.cooldown}s</span>
                </div>
                <div class="desc-text">${sk.description}</div>
              </div>
            `;
            })
            .join('')}
        </div>
      </div>
    `;

    const chosenMap = MAP_BY_ID[state.selectedMapId] ?? MAP_CONFIG;
    const mapMeta: Record<string, { badge: string; themeColor: string; desc: string; previewBg: string }> = {
      shattered_ravine_citadel: {
        badge: '2.5D 초원 요새',
        themeColor: '#4ade80',
        desc: '출구 1 · 입구 2 · 타워 스팟 23개 · 강물 협곡 & 흙길',
        previewBg: 'linear-gradient(135deg, #4b781a 0%, #6ea32b 55%, #0e94a8 100%)',
      },
      mechanic_city: {
        badge: '2.5D 메카닉 도시',
        themeColor: '#38bdf8',
        desc: '출구 2 · 입구 2 · 타워 스팟 25개 · 강철 아케이드 & 냉각 수로',
        previewBg: 'linear-gradient(135deg, #1e293b 0%, #0f172a 55%, #0284c7 100%)',
      },
      volcanic_caldera: {
        badge: '2.5D 화산 칼데라',
        themeColor: '#fb923c',
        desc: '출구 2 · 입구 2 · 타워 스팟 21개 · 마그마 강 & 용암 군단',
        previewBg: 'linear-gradient(135deg, #2b1610 0%, #7c2d12 55%, #ea580c 100%)',
      },
      frozen_glacier: {
        badge: '2.5D 얼어붙은 빙하',
        themeColor: '#7dd3fc',
        desc: '출구 1 · 입구 2 · 타워 스팟 20개 · 빙결 협곡 & 서리 군단',
        previewBg: 'linear-gradient(135deg, #0f2537 0%, #0369a1 55%, #38bdf8 100%)',
      },
      cursed_necropolis: {
        badge: '2.5D 네크로폴리스',
        themeColor: '#c084fc',
        desc: '출구 2 · 입구 2 · 타워 스팟 20개 · 언데드 군단',
        previewBg: 'linear-gradient(135deg, #140f1d 0%, #4c1d95 55%, #10b981 100%)',
      },
      sunscorched_desert: {
        badge: '북→남 사막 오아시스',
        themeColor: '#f59e0b',
        desc: '북쪽 입구 2 → 남쪽 피라미드 1 · 타워 스팟 21개 · 사막 & 오아시스',
        previewBg: 'linear-gradient(135deg, #78350f 0%, #d97706 55%, #0d9488 100%)',
      },
      abyssal_coral_temple: {
        badge: '북→남 심해 산호 신전',
        themeColor: '#22d3ee',
        desc: '북쪽 입구 2 → 남쪽 성소 2 · 타워 스팟 21개 · 심해 아틀란티스',
        previewBg: 'linear-gradient(135deg, #082f49 0%, #0e7490 55%, #a855f7 100%)',
      },
      celestial_sky_citadel: {
        badge: '북→남 천공 부유 성채',
        themeColor: '#fde047',
        desc: '북쪽 입구 2 → 남쪽 태양 성채 1 · 타워 스팟 16개 · 구름 위 공중 섬',
        previewBg: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 55%, #fef08a 100%)',
      },
      twilight_sakura_citadel: {
        badge: '성벽 방어전',
        themeColor: '#f472b6',
        desc: '입구 3 → 성채 1 · 성벽 HP 50,000 · 원거리 강화 · 100웨이브 방어 시 승리',
        previewBg: 'linear-gradient(135deg, #3b0764 0%, #be185d 55%, #f472b6 100%)',
      },
    };
    const mapCardsHtml = MAP_LIST.map((m, idx) => {
      const stageNum = idx + 1;
      const isLocked = state.gameMode === 'stage' && stageNum > state.unlockedStage;
      const isSelected = m.id === chosenMap.id;
      const meta = mapMeta[m.id] ?? {
        badge: '무한 전장',
        themeColor: '#facc15',
        desc: `입구 ${m.spawnPortals.length} · 타워 스팟 ${m.buildNodes.length}개`,
        previewBg: 'linear-gradient(135deg, #1e293b, #0f172a)',
      };
      const exits = m.exitPoints?.length ? m.exitPoints : [m.exitPoint];
      const roadColor =
        m.theme === 'mechanic'
          ? '#38bdf8'
          : m.theme === 'volcanic'
            ? '#fb923c'
            : m.theme === 'glacial'
              ? '#bae6fd'
              : m.theme === 'necropolis'
                ? '#c084fc'
                : m.theme === 'desert'
                  ? '#fcd34d'
                  : m.theme === 'abyssal'
                    ? '#67e8f9'
                    : m.theme === 'sky'
                      ? '#fef08a'
                      : m.theme === 'sakura'
                        ? '#f472b6'
                        : '#e4cfa0';
      const miniPaths = m.paths
        .map(
          (p) =>
            `<polyline fill="none" stroke="${roadColor}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" points="${p.waypoints
              .map((w) => `${((w.x / m.width) * 180).toFixed(1)},${((w.y / m.height) * 86).toFixed(1)}`)
              .join(' ')}" />`,
        )
        .join('');
      const miniStarts = m.spawnPortals
        .map(
          (sp) =>
            `<circle cx="${((sp.position.x / m.width) * 180).toFixed(1)}" cy="${((sp.position.y / m.height) * 86).toFixed(1)}" r="4.5" fill="#ef4444" stroke="#fff" stroke-width="1.2" />`,
        )
        .join('');
      const miniExits = exits
        .map(
          (ex) =>
            `<circle cx="${((ex.x / m.width) * 180).toFixed(1)}" cy="${((ex.y / m.height) * 86).toFixed(1)}" r="4.5" fill="#38bdf8" stroke="#fff" stroke-width="1.2" />`,
        )
        .join('');
      return `
        <div class="map-select-card ${isSelected ? 'selected' : ''} ${isLocked ? 'locked' : ''}" data-map-id="${m.id}">
          <div class="map-mini-preview" style="background:${meta.previewBg}">
            <svg viewBox="0 0 180 86" class="map-mini-svg">
              ${miniPaths}
              ${miniStarts}
              ${miniExits}
            </svg>
            <span class="map-theme-pill" style="border-color:${meta.themeColor};color:${meta.themeColor}">${isLocked ? `🔒 STAGE ${stageNum}` : `STAGE ${stageNum} · ${meta.badge}`}</span>
          </div>
          <div class="map-card-body">
            <div class="map-card-title">${isLocked ? `🔒 ${m.name}` : m.name}</div>
          </div>
        </div>
      `;
    }).join('');

    const hofRowsHtml = !this.hallOfFameLoaded
      ? `<div class="hof-empty">불러오는 중...</div>`
      : this.hallOfFame.length === 0
        ? `<div class="hof-empty">아직 기록된 영웅이 없습니다.</div>`
        : this.hallOfFame
            .slice(0, 10)
            .map((entry, idx) => {
              const rank = idx + 1;
              const rankLabel = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`;
              const rankCls = rank <= 3 ? `top-${rank}` : '';
              const titleTip = `${entry.nickname} · ${entry.heroName} · WAVE ${entry.wave} · ${entry.score.toLocaleString()}점`;
              return `
                <div class="hof-row ${rankCls}" title="${this.escapeHtml(titleTip)}">
                  <span class="hof-rank">${rankLabel}</span>
                  <span class="hof-nick">${this.escapeHtml(entry.nickname)}</span>
                  <span class="hof-wave">${entry.victory ? '👑' : ''}W${entry.wave}</span>
                  <span class="hof-score">${entry.score.toLocaleString()}</span>
                </div>
              `;
            })
            .join('');

    const playerBadgeHtml = state.playerId
      ? ` · 🪪 ${this.escapeHtml(state.playerId)} (STAGE ${state.unlockedStage} · 💎 ${state.diamonds.toLocaleString()} · 최고 ${state.playerHighScore.toLocaleString()}점)`
      : '';

    const idPromptHtml = this.idPromptOpen
      ? `
        <div class="id-prompt-backdrop">
          <form class="id-prompt-card id-prompt-form">
            <h3>🪪 지휘관 ID 입력</h3>
            <p class="id-prompt-desc">입력한 ID를 파일에 저장하여 해금 스테이지·다이아몬드·최고 점수를 관리합니다.</p>
            <input
              id="player-id-input"
              type="text"
              maxlength="20"
              placeholder="지휘관 ID 입력 (예: dragon, 아빠)"
              value="${this.escapeHtml(this.idDraft)}"
              ${this.idPromptSubmitting ? 'disabled' : ''}
            />
            <div class="id-prompt-preview" id="player-id-preview">${this.escapeHtml(this.getIdPreviewText(this.idDraft))}</div>
            ${this.idPromptError ? `<div class="id-prompt-error">${this.escapeHtml(this.idPromptError)}</div>` : '<div class="id-prompt-error"></div>'}
            <div class="id-prompt-actions">
              <button type="button" class="btn" data-action="cancel-id-prompt" ${this.idPromptSubmitting ? 'disabled' : ''}>취소</button>
              <button type="submit" class="btn primary" ${this.idPromptSubmitting ? 'disabled' : ''}>
                ${this.idPromptSubmitting ? '불러오는 중...' : this.idPromptAutoStart ? '⚔️ 확인 및 출격' : '✅ ID 적용'}
              </button>
            </div>
          </form>
        </div>
      `
      : '';

    const modeSubtitle =
      state.gameMode === 'endless'
        ? `${chosenMap.name} · ${chosen.title} ${chosen.name} · 무한모드${playerBadgeHtml}`
        : `STAGE ${state.stageIndex} / ${MAP_LIST.length} (${chosenMap.name}) · ${chosen.title} ${chosen.name} · 목표 ${WAVE_SCALING_CONFIG.maxWaves ?? 100} WAVE${playerBadgeHtml}`;

    const idSwitchLabel = state.playerId
      ? `🪪 ${this.escapeHtml(state.playerId)} · ID 변경`
      : '🪪 지휘관 ID 설정';

    this.heroModalEl.innerHTML = `
      <div class="hero-select-modal">
        <div class="modal-header hero-select-topbar">
          <h1>🏰 Castle Defence</h1>
          <div class="hero-select-topbar-right">
            <p>${modeSubtitle}</p>
            <button type="button" class="map-hud-render-btn ${this.renderMode === '3d' ? 'mode-3d' : 'mode-2d'}" data-action="toggle-render-mode" title="2D 클래식 / 2.5D GPU 3D 모드 전환 (단축키 V)">${this.renderMode === '3d' ? '✨ GPU 3D' : '🖼️ 클래식 2D'}</button>
            <button type="button" class="btn sm affinity-guide-btn" data-action="open-affinity">⚔️ 상성표</button>
            <button type="button" class="btn sm id-switch-btn" data-action="open-id-prompt">${idSwitchLabel}</button>
          </div>
        </div>
        <div class="lobby-dual-layout">
          <div class="lobby-hero-pane">
            <div class="lobby-section-label">⚔️ 영웅 선택 (${HERO_LIST.length}인)</div>
            <div class="lobby-hero-scroll">
              <div class="hero-roster-grid">${rosterHtml}</div>
              ${detailHtml}
            </div>
            <div class="hero-start-bar">
              <button class="btn primary btn-start" data-action="start-game">
                ⚔️ [${chosenMap.name}] · [${chosen.title} ${chosen.name}] 출격하기
              </button>
            </div>
          </div>
          <div class="lobby-map-pane">
            <div class="lobby-section-header-row">
              <div class="lobby-section-label">🗺️ 맵 선택</div>
              <label class="mode-toggle-label" title="체크 시 무한모드, 미선택 시 스테이지 모드">
                <input type="checkbox" id="endless-mode-checkbox" ${state.gameMode === 'endless' ? 'checked' : ''} />
                <span>무한모드</span>
              </label>
            </div>
            <div class="map-select-list">${mapCardsHtml}</div>
          </div>
          <div class="lobby-hof-pane">
            <div class="lobby-section-label">🏆 명예의 전당 (TOP 10)</div>
            <div class="hof-compact-list">${hofRowsHtml}</div>
            <div class="hero-last-updated">Last Updated: ${this.formatLastUpdated()}</div>
          </div>
        </div>
        ${idPromptHtml}
      </div>
    `;
    this.startHeroPreview(chosen.id);
  }

  private formatLastUpdated(): string {
    const raw = typeof __LAST_UPDATED__ !== 'undefined' ? __LAST_UPDATED__ : '';
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) return raw || '-';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  private renderGameOverModal(state: GameState): void {
    if (state.phase !== 'game_over') {
      this.clearStageAdvanceTimer();
      this.scoreSubmitted = false;
      this.scoreSubmitting = false;
      this.scoreAutoSubmitStarted = false;
      this.scoreSubmitMessage = null;
      this.gameOverModalEl.classList.add('hidden');
      return;
    }
    this.gameOverModalEl.classList.remove('hidden');

    if (
      state.playerId &&
      !this.scoreAutoSubmitStarted &&
      !this.scoreSubmitted &&
      !this.scoreSubmitting
    ) {
      this.scoreAutoSubmitStarted = true;
      void this.handleScoreSubmit(state.playerId);
      return;
    }

    const maxWaves = WAVE_SCALING_CONFIG.maxWaves ?? 100;
    const isVictory = state.victory;
    const isStageMode = state.gameMode === 'stage';
    const hasNextStage = isVictory && isStageMode && state.stageIndex < MAP_LIST.length;

    const badgeText = !isVictory
      ? 'DEFEAT'
      : isStageMode
        ? hasNextStage
          ? 'STAGE CLEAR'
          : 'ALL STAGES CLEAR'
        : 'VICTORY';

    const titleText = !isVictory
      ? '성채 함락 (GAME OVER)'
      : isStageMode
        ? hasNextStage
          ? `🎉 STAGE ${state.stageIndex} 클리어! (${maxWaves} WAVE 정복)`
          : `🏆 전 스테이지 클리어! (${maxWaves} WAVE 정복)`
        : `🏆 최종 승리! (${maxWaves} WAVE 정복)`;

    const nextMap = hasNextStage ? MAP_LIST[state.stageIndex] : null;
    const stageClearBannerHtml = hasNextStage && nextMap
      ? `<div class="stage-clear-banner">✨ 스테이지 클리어! 잠시 후 STAGE ${state.stageIndex + 1} (${this.escapeHtml(nextMap.name)})로 전환됩니다...</div>`
      : '';

    if (hasNextStage && this.stageAdvanceTimer === null && !this.scoreSubmitting) {
      this.stageAdvanceTimer = window.setTimeout(() => {
        this.stageAdvanceTimer = null;
        if (this.engine.getState().phase === 'game_over') {
          this.engine.advanceToNextStage();
        }
      }, 3500);
    }

    const recordSectionHtml = this.scoreSubmitted
      ? `<div class="score-record-done">${this.escapeHtml(this.scoreSubmitMessage ?? '✅ 명예의 전당에 기록되었습니다!')}</div>`
      : state.playerId
        ? `<div class="score-record-done">💾 [${this.escapeHtml(state.playerId)}] 명예의 전당 점수 자동 기록 중...</div>`
        : `
          <form class="score-record-form">
            <input
              id="hall-nickname-input"
              type="text"
              maxlength="16"
              placeholder="닉네임 입력 (최대 16자)"
              value="${this.escapeHtml(this.nicknameDraft)}"
              ${this.scoreSubmitting ? 'disabled' : ''}
            />
            <button type="submit" class="btn primary" ${this.scoreSubmitting ? 'disabled' : ''}>
              ${this.scoreSubmitting ? '저장 중...' : '🏆 점수 기록'}
            </button>
          </form>
        `;

    const nextStageBtnHtml = hasNextStage
      ? `<button class="btn primary" data-action="next-stage">➡️ 다음 스테이지 (STAGE ${state.stageIndex + 1} · 난이도 +${state.stageIndex * 5}%)</button>`
      : '';

    const playerHighHtml = state.playerId
      ? `<div class="stat-box stat-box-full"><span>👑 ${this.escapeHtml(state.playerId)} 최고 점수</span><strong>${state.playerHighScore.toLocaleString()}</strong></div>`
      : '';

    const clearDiamondsHtml =
      state.lastClearDiamonds > 0
        ? `<div class="stat-box stat-box-full"><span>💎 클리어 보상 다이아몬드</span><strong style="color:#7dd3fc">+${state.lastClearDiamonds.toLocaleString()} 💎 (보유 ${state.diamonds.toLocaleString()} 💎)</strong></div>`
        : '';

    const sessionDiamondsHtml =
      state.sessionDiamondsEarned > 0
        ? `<div class="stat-box stat-box-full"><span>💎 이번 전투 획득 다이아몬드</span><strong style="color:#38bdf8">+${state.sessionDiamondsEarned.toLocaleString()} 💎 · 보유 ${state.diamonds.toLocaleString()} 💎</strong></div>`
        : '';

    this.gameOverModalEl.innerHTML = `
      <div class="gameover-modal ${isVictory ? 'victory' : ''}">
        <div class="gameover-header">
          <div class="gameover-badge">${badgeText}</div>
          <h2>${titleText}</h2>
        </div>
        ${stageClearBannerHtml}
        <div class="stats-grid">
          <div class="stat-box"><span>스테이지</span><strong>STAGE ${state.stageIndex} / ${MAP_LIST.length} (+${(state.stageIndex - 1) * 5}%)</strong></div>
          <div class="stat-box"><span>도달 웨이브</span><strong>WAVE ${state.wave.currentWave} / ${state.gameMode === 'endless' ? '∞' : maxWaves}</strong></div>
          <div class="stat-box"><span>총 처치 수</span><strong>${state.totalKills.toLocaleString()}</strong></div>
          <div class="stat-box stat-box-highlight"><span>최종 점수</span><strong>${state.score.toLocaleString()}</strong></div>
          ${clearDiamondsHtml}
          ${sessionDiamondsHtml}
          ${playerHighHtml}
        </div>
        ${recordSectionHtml}
        <div class="gameover-actions">
          ${nextStageBtnHtml}
          <div class="action-row">
            <button class="btn ${hasNextStage ? '' : 'primary'}" data-action="restart">다시 도전</button>
            <button class="btn" data-action="change-hero">영웅 재선택</button>
          </div>
        </div>
      </div>
    `;
  }
}
