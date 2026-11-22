export type SpriteKey =
  | 'tower_barracks'
  | 'tower_paladins'
  | 'tower_barbarians'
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
  | 'hero_archer'
  | 'hero_mage'
  | 'hero_swordsman'
  | 'enemy_goblin'
  | 'enemy_knight'
  | 'enemy_acolyte'
  | 'enemy_harpy'
  | 'enemy_boss'
  | 'unit_soldier'
  | 'unit_golem'
  | 'castle';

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
    localPath: '/assets/tower_barracks.png',
    onlineFallbackUrl: iconify('barracks', '#dbeafe'),
  },
  tower_paladins: {
    localPath: '/assets/tower_paladins.png',
    onlineFallbackUrl: iconify('holy-symbol', '#fef08a'),
  },
  tower_barbarians: {
    localPath: '/assets/tower_barbarians.png',
    onlineFallbackUrl: iconify('barbarian', '#fecaca'),
  },
  tower_archer: {
    localPath: '/assets/tower_archer.png',
    onlineFallbackUrl: iconify('bow-arrow', '#dcfce7'),
  },
  tower_rangers: {
    localPath: '/assets/tower_rangers.png',
    onlineFallbackUrl: iconify('archer', '#a7f3d0'),
  },
  tower_musketeers: {
    localPath: '/assets/tower_musketeers.png',
    onlineFallbackUrl: iconify('musket', '#99f6e4'),
  },
  tower_mage: {
    localPath: '/assets/tower_mage.png',
    onlineFallbackUrl: iconify('wizard-staff', '#f3e8ff'),
  },
  tower_arcane_wizard: {
    localPath: '/assets/tower_arcane_wizard.png',
    onlineFallbackUrl: iconify('lightning-trio', '#f5d0fe'),
  },
  tower_sorcerer: {
    localPath: '/assets/tower_sorcerer.png',
    onlineFallbackUrl: iconify('golem-head', '#fed7aa'),
  },
  tower_artillery: {
    localPath: '/assets/tower_artillery.png',
    onlineFallbackUrl: iconify('cannon', '#fef3c7'),
  },
  tower_big_bertha: {
    localPath: '/assets/tower_big_bertha.png',
    onlineFallbackUrl: iconify('cannons', '#fdba74'),
  },
  tower_tesla: {
    localPath: '/assets/tower_tesla.png',
    onlineFallbackUrl: iconify('tesla-turret', '#bae6fd'),
  },

  // Heroes (4 classes)
  hero_tank: {
    localPath: '/assets/hero_tank.png',
    onlineFallbackUrl: iconify('knight-banner', '#ffffff'),
  },
  hero_archer: {
    localPath: '/assets/hero_archer.png',
    onlineFallbackUrl: iconify('hood', '#ffffff'),
  },
  hero_mage: {
    localPath: '/assets/hero_mage.png',
    onlineFallbackUrl: iconify('wizard-staff', '#ffffff'),
  },
  hero_swordsman: {
    localPath: '/assets/hero_swordsman.png',
    onlineFallbackUrl: iconify('crossed-swords', '#ffffff'),
  },

  // Enemies (5 archetypes)
  enemy_goblin: {
    localPath: '/assets/enemy_goblin.png',
    onlineFallbackUrl: iconify('goblin-head', '#ecfccb'),
  },
  enemy_knight: {
    localPath: '/assets/enemy_knight.png',
    onlineFallbackUrl: iconify('orc-head', '#e2e8f0'),
  },
  enemy_acolyte: {
    localPath: '/assets/enemy_acolyte.png',
    onlineFallbackUrl: iconify('cultist', '#ede9fe'),
  },
  enemy_harpy: {
    localPath: '/assets/enemy_harpy.png',
    onlineFallbackUrl: iconify('harpy', '#cffafe'),
  },
  enemy_boss: {
    localPath: '/assets/enemy_boss.png',
    onlineFallbackUrl: iconify('crowned-skull', '#fecdd3'),
  },

  // Allied units & Castle
  unit_soldier: {
    localPath: '/assets/unit_soldier.png',
    onlineFallbackUrl: iconify('great-helm', '#ffffff'),
  },
  unit_golem: {
    localPath: '/assets/unit_golem.png',
    onlineFallbackUrl: iconify('golem-head', '#fed7aa'),
  },
  castle: {
    localPath: '/assets/castle.png',
    onlineFallbackUrl: iconify('castle', '#bfdbfe'),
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
