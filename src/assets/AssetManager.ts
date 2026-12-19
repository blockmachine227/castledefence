export type SpriteKey =
  | 'tower_barracks'
  | 'tower_paladins'
  | 'tower_barbarians'
  | 'tower_magic_school'
  | 'tower_archer'
  | 'tower_rangers'
  | 'tower_musketeers'
  | 'tower_mage'
  | 'tower_arcane_wizard'
  | 'tower_sorcerer'
  | 'tower_artillery'
  | 'tower_big_bertha'
  | 'tower_tesla'
  | 'hero_tank'
  | 'hero_tank_attack'
  | 'hero_tank_skill1'
  | 'hero_tank_skill2'
  | 'hero_tank_skill3'
  | 'hero_archer'
  | 'hero_archer_attack'
  | 'hero_archer_skill1'
  | 'hero_archer_skill2'
  | 'hero_archer_skill3'
  | 'hero_mage'
  | 'hero_mage_attack'
  | 'hero_mage_skill1'
  | 'hero_mage_skill2'
  | 'hero_mage_skill3'
  | 'hero_swordsman'
  | 'hero_swordsman_attack'
  | 'hero_swordsman_skill1'
  | 'hero_swordsman_skill2'
  | 'hero_swordsman_skill3'
  | 'hero_pyromancer'
  | 'hero_pyromancer_attack'
  | 'hero_pyromancer_skill1'
  | 'hero_pyromancer_skill2'
  | 'hero_pyromancer_skill3'
  | 'hero_thor'
  | 'hero_mordred'
  | 'hero_terrak'
  | 'hero_warlock'
  | 'hero_alchemist'
  | 'hero_horus'
  | 'hero_goku'
  | 'enemy_goblin'
  | 'enemy_knight'
  | 'enemy_acolyte'
  | 'enemy_harpy'
  | 'enemy_boss'
  | 'boss_phantom_lord'
  | 'boss_archmage_lord'
  | 'boss_pirate_lord'
  | 'boss_medusa'
  | 'unit_soldier'
  | 'unit_golem'
  | 'castle'
  | 'castle_necropolis'
  | 'castle_volcanic'
  | 'necro_skeleton_warrior'
  | 'necro_zombie_boss'
  | 'necro_skeleton_mage'
  | 'necro_zombie_runner'
  | 'necro_gargoyle'
  | 'necro_overlord'
  | 'necro_banshee'
  | 'mecha_scout'
  | 'mecha_tank'
  | 'mecha_sniper'
  | 'mecha_striker'
  | 'mecha_drone'
  | 'mecha_overlord'
  | 'du_bullet';

interface SpriteManifestEntry {
  localPath: string;
  onlineFallbackUrl: string;
}

const iconify = (slug: string, hexColor: string): string =>
  `https://api.iconify.design/game-icons/${slug}.svg?color=${encodeURIComponent(hexColor)}&width=64&height=64`;

/**
 * Local PNG overrides in `public/assets/<key>.png` always take priority.
 * If not present locally, AssetManager falls back to verified online Game Icons SVGs,
 * and finally CanvasRenderer falls back gracefully to procedural geometric graphics.
 */
export const SPRITE_MANIFEST: Record<SpriteKey, SpriteManifestEntry> = {
  // Base Towers & Tier 4 Specializations
  tower_barracks: {
    localPath: 'assets/tower_barracks.png',
    onlineFallbackUrl: iconify('barracks', '#dbeafe'),
  },
  tower_paladins: {
    localPath: 'assets/tower_paladins.png',
    onlineFallbackUrl: iconify('holy-symbol', '#fef08a'),
  },
  tower_barbarians: {
    localPath: 'assets/tower_barbarians.png',
    onlineFallbackUrl: iconify('barbarian', '#fecaca'),
  },
  tower_magic_school: {
    localPath: 'assets/towers/tower_magic_school.png',
    onlineFallbackUrl: iconify('magic-swirl', '#c4b5fd'),
  },
  tower_archer: {
    localPath: 'assets/tower_archer.png',
    onlineFallbackUrl: iconify('bow-arrow', '#dcfce7'),
  },
  tower_rangers: {
    localPath: 'assets/tower_rangers.png',
    onlineFallbackUrl: iconify('archer', '#a7f3d0'),
  },
  tower_musketeers: {
    localPath: 'assets/tower_musketeers.png',
    onlineFallbackUrl: iconify('musket', '#99f6e4'),
  },
  tower_mage: {
    localPath: 'assets/tower_mage.png',
    onlineFallbackUrl: iconify('wizard-staff', '#f3e8ff'),
  },
  tower_arcane_wizard: {
    localPath: 'assets/tower_arcane_wizard.png',
    onlineFallbackUrl: iconify('lightning-trio', '#f5d0fe'),
  },
  tower_sorcerer: {
    localPath: 'assets/tower_sorcerer.png',
    onlineFallbackUrl: iconify('golem-head', '#fed7aa'),
  },
  tower_artillery: {
    localPath: 'assets/tower_artillery.png',
    onlineFallbackUrl: iconify('cannon', '#fef3c7'),
  },
  tower_big_bertha: {
    localPath: 'assets/tower_big_bertha.png',
    onlineFallbackUrl: iconify('cannons', '#fdba74'),
  },
  tower_tesla: {
    localPath: 'assets/tower_tesla.png',
    onlineFallbackUrl: iconify('tesla-turret', '#bae6fd'),
  },

  // Heroes (5 classes + action poses: attack, skill1, skill2, skill3)
  hero_tank: {
    localPath: 'assets/hero_tank.png',
    onlineFallbackUrl: iconify('knight-banner', '#ffffff'),
  },
  hero_tank_attack: {
    localPath: 'assets/hero_tank_attack.png',
    onlineFallbackUrl: iconify('knight-banner', '#fde047'),
  },
  hero_tank_skill1: {
    localPath: 'assets/hero_tank_skill1.png',
    onlineFallbackUrl: iconify('knight-banner', '#93c5fd'),
  },
  hero_tank_skill2: {
    localPath: 'assets/hero_tank_skill2.png',
    onlineFallbackUrl: iconify('knight-banner', '#facc15'),
  },
  hero_tank_skill3: {
    localPath: 'assets/hero_tank_skill3.png',
    onlineFallbackUrl: iconify('knight-banner', '#fef08a'),
  },
  hero_archer: {
    localPath: 'assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#ffffff'),
  },
  hero_archer_attack: {
    localPath: 'assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#93c5fd'),
  },
  hero_archer_skill1: {
    localPath: 'assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#86efac'),
  },
  hero_archer_skill2: {
    localPath: 'assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#38bdf8'),
  },
  hero_archer_skill3: {
    localPath: 'assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#4ade80'),
  },
  hero_mage: {
    localPath: 'assets/hero_mage.png',
    onlineFallbackUrl: iconify('wizard-staff', '#ffffff'),
  },
  hero_mage_attack: {
    localPath: 'assets/hero_mage_attack.png',
    onlineFallbackUrl: iconify('wizard-staff', '#e879f9'),
  },
  hero_mage_skill1: {
    localPath: 'assets/hero_mage_skill1.png',
    onlineFallbackUrl: iconify('wizard-staff', '#38bdf8'),
  },
  hero_mage_skill2: {
    localPath: 'assets/hero_mage_skill2.png',
    onlineFallbackUrl: iconify('wizard-staff', '#f97316'),
  },
  hero_mage_skill3: {
    localPath: 'assets/hero_mage_skill3.png',
    onlineFallbackUrl: iconify('wizard-staff', '#c084fc'),
  },
  hero_swordsman: {
    localPath: 'assets/hero_swordsman.png',
    onlineFallbackUrl: iconify('crossed-swords', '#ffffff'),
  },
  hero_swordsman_attack: {
    localPath: 'assets/hero_swordsman_attack.png',
    onlineFallbackUrl: iconify('crossed-swords', '#38bdf8'),
  },
  hero_swordsman_skill1: {
    localPath: 'assets/hero_swordsman_skill1.png',
    onlineFallbackUrl: iconify('crossed-swords', '#f87171'),
  },
  hero_swordsman_skill2: {
    localPath: 'assets/hero_swordsman_skill2.png',
    onlineFallbackUrl: iconify('crossed-swords', '#facc15'),
  },
  hero_swordsman_skill3: {
    localPath: 'assets/hero_swordsman_skill3.png',
    onlineFallbackUrl: iconify('crossed-swords', '#ef4444'),
  },
  hero_pyromancer: {
    localPath: 'assets/hero_pyromancer.png',
    onlineFallbackUrl: iconify('flame', '#f97316'),
  },
  hero_pyromancer_attack: {
    localPath: 'assets/hero_pyromancer_attack.png',
    onlineFallbackUrl: iconify('flame', '#fb923c'),
  },
  hero_pyromancer_skill1: {
    localPath: 'assets/hero_pyromancer_skill1.png',
    onlineFallbackUrl: iconify('flame', '#ef4444'),
  },
  hero_pyromancer_skill2: {
    localPath: 'assets/hero_pyromancer_skill2.png',
    onlineFallbackUrl: iconify('flame', '#ea580c'),
  },
  hero_pyromancer_skill3: {
    localPath: 'assets/hero_pyromancer_skill3.png',
    onlineFallbackUrl: iconify('flame', '#facc15'),
  },
  hero_thor: {
    localPath: 'assets/hero_thor.png',
    onlineFallbackUrl: iconify('thor-hammer', '#38bdf8'),
  },
  hero_mordred: {
    localPath: 'assets/hero_mordred.png',
    onlineFallbackUrl: iconify('grim-reaper', '#a855f7'),
  },
  hero_terrak: {
    localPath: 'assets/hero_terrak.png',
    onlineFallbackUrl: iconify('golem-head', '#c084fc'),
  },
  hero_warlock: {
    localPath: 'assets/hero_warlock.png',
    onlineFallbackUrl: iconify('wizard-staff', '#a855f7'),
  },
  hero_alchemist: {
    localPath: 'assets/hero_alchemist.png',
    onlineFallbackUrl: iconify('potion-ball', '#22c55e'),
  },
  hero_horus: {
    localPath: 'assets/hero_horus.png',
    onlineFallbackUrl: iconify('sun', '#facc15'),
  },
  hero_goku: {
    localPath: 'assets/hero_goku.png',
    onlineFallbackUrl: iconify('fire', '#38bdf8'),
  },

  // Enemies (5 archetypes)
  enemy_goblin: {
    localPath: 'assets/enemy_goblin.png',
    onlineFallbackUrl: iconify('goblin-head', '#ecfccb'),
  },
  enemy_knight: {
    localPath: 'assets/enemy_knight.png',
    onlineFallbackUrl: iconify('orc-head', '#e2e8f0'),
  },
  enemy_acolyte: {
    localPath: 'assets/enemy_acolyte.png',
    onlineFallbackUrl: iconify('cultist', '#ede9fe'),
  },
  enemy_harpy: {
    localPath: 'assets/enemy_harpy.png',
    onlineFallbackUrl: iconify('harpy', '#cffafe'),
  },
  enemy_boss: {
    localPath: 'assets/enemy_boss.png',
    onlineFallbackUrl: iconify('crowned-skull', '#fecdd3'),
  },
  boss_phantom_lord: {
    localPath: 'assets/boss_phantom_lord.png',
    onlineFallbackUrl: iconify('grim-reaper', '#22d3ee'),
  },
  boss_archmage_lord: {
    localPath: 'assets/boss_archmage_lord.png',
    onlineFallbackUrl: iconify('lich', '#e879f9'),
  },
  boss_pirate_lord: {
    localPath: 'assets/boss_pirate_lord.png',
    onlineFallbackUrl: iconify('pirate-skull', '#22d3ee'),
  },
  boss_medusa: {
    localPath: 'assets/boss_medusa.png',
    onlineFallbackUrl: iconify('snake', '#6ee7b7'),
  },

  // Allied units & Castle
  unit_soldier: {
    localPath: 'assets/unit_soldier.png',
    onlineFallbackUrl: iconify('great-helm', '#ffffff'),
  },
  unit_golem: {
    localPath: 'assets/unit_golem.png',
    onlineFallbackUrl: iconify('golem-head', '#fed7aa'),
  },
  du_bullet: {
    localPath: 'assets/du_bullet.png',
    onlineFallbackUrl: iconify('bullet', '#84cc16'),
  },
  castle: {
    localPath: 'assets/castle_arch.svg',
    onlineFallbackUrl: iconify('castle', '#bfdbfe'),
  },
  castle_necropolis: {
    localPath: 'assets/castle_necropolis.svg',
    onlineFallbackUrl: iconify('castle', '#c084fc'),
  },
  castle_volcanic: {
    localPath: 'assets/castle_volcanic.svg',
    onlineFallbackUrl: iconify('castle', '#fb923c'),
  },
  necro_skeleton_warrior: {
    localPath: 'assets/necro_skeleton_warrior.svg',
    onlineFallbackUrl: iconify('skull', '#e2e8f0'),
  },
  necro_zombie_boss: {
    localPath: 'assets/necro_zombie_boss.svg',
    onlineFallbackUrl: iconify('zombie', '#a3e635'),
  },
  necro_skeleton_mage: {
    localPath: 'assets/necro_skeleton_mage.svg',
    onlineFallbackUrl: iconify('wizard-staff', '#4ade80'),
  },
  necro_zombie_runner: {
    localPath: 'assets/necro_zombie_runner.svg',
    onlineFallbackUrl: iconify('zombie', '#84cc16'),
  },
  necro_gargoyle: {
    localPath: 'assets/necro_gargoyle.svg',
    onlineFallbackUrl: iconify('gargoyle', '#94a3b8'),
  },
  necro_overlord: {
    localPath: 'assets/necro_overlord.svg',
    onlineFallbackUrl: iconify('grim-reaper', '#22d3ee'),
  },
  necro_banshee: {
    localPath: 'assets/necro_banshee.svg',
    onlineFallbackUrl: iconify('ghost', '#67e8f9'),
  },
  mecha_scout: {
    localPath: 'assets/mecha_scout.svg',
    onlineFallbackUrl: iconify('robot', '#38bdf8'),
  },
  mecha_tank: {
    localPath: 'assets/mecha_tank.svg',
    onlineFallbackUrl: iconify('robot-industrial', '#eab308'),
  },
  mecha_sniper: {
    localPath: 'assets/mecha_sniper.svg',
    onlineFallbackUrl: iconify('target', '#ef4444'),
  },
  mecha_striker: {
    localPath: 'assets/mecha_striker.svg',
    onlineFallbackUrl: iconify('robot-angry', '#f97316'),
  },
  mecha_drone: {
    localPath: 'assets/mecha_drone.svg',
    onlineFallbackUrl: iconify('drone', '#38bdf8'),
  },
  mecha_overlord: {
    localPath: 'assets/mecha_overlord.svg',
    onlineFallbackUrl: iconify('robot-dead', '#dc2626'),
  },
};

export type AssetSource = 'loading' | 'local' | 'online' | 'failed';

interface CachedSprite {
  image: HTMLImageElement | null;
  source: AssetSource;
}

export class AssetManager {
  private readonly cache = new Map<SpriteKey, CachedSprite>();

  preloadAll(): void {
    const keys = Object.keys(SPRITE_MANIFEST) as SpriteKey[];
    for (const key of keys) {
      this.loadSprite(key);
    }
  }

  private loadSprite(key: SpriteKey): void {
    if (this.cache.has(key)) return;
    const entry = SPRITE_MANIFEST[key];
    this.cache.set(key, { image: null, source: 'loading' });

    // Step 1: Try local PNG in public/assets/<key>.png
    const localImg = new Image();
    localImg.onload = () => {
      if (localImg.naturalWidth > 0 && localImg.naturalHeight > 0) {
        this.cache.set(key, { image: localImg, source: 'local' });
      } else {
        this.loadOnlineFallback(key, entry.onlineFallbackUrl);
      }
    };
    localImg.onerror = () => {
      // Step 2: Local PNG not found -> load online sprite fallback
      this.loadOnlineFallback(key, entry.onlineFallbackUrl);
    };
    localImg.src = entry.localPath;
  }

  private loadOnlineFallback(key: SpriteKey, url: string): void {
    const onlineImg = new Image();
    onlineImg.crossOrigin = 'anonymous';
    onlineImg.onload = () => {
      if (onlineImg.naturalWidth > 0 && onlineImg.naturalHeight > 0) {
        this.cache.set(key, { image: onlineImg, source: 'online' });
      } else {
        this.cache.set(key, { image: null, source: 'failed' });
      }
    };
    onlineImg.onerror = () => {
      this.cache.set(key, { image: null, source: 'failed' });
    };
    onlineImg.src = url;
  }

  getSprite(key: SpriteKey): HTMLImageElement | null {
    const entry = this.cache.get(key);
    if (!entry) {
      this.loadSprite(key);
      return null;
    }
    return entry.image;
  }

  getSource(key: SpriteKey): AssetSource {
    return this.cache.get(key)?.source ?? 'loading';
  }
}
