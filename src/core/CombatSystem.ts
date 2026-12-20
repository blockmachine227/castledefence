import type { ArmorType, AttackStyle, DamageType, EnemyInstance, TargetDomain, Vec2 } from '../types';
import { clamp, dist } from './math';

export interface AffinityMeta {
  label: string;
  icon: string;
  color: string;
  desc: string;
  examples: string;
}

export const ATTACK_STYLE_ORDER: readonly AttackStyle[] = [
  'melee',
  'pierce',
  'explosive',
  'magic',
  'elemental',
  'chemical',
];

export const ARMOR_TYPE_ORDER: readonly ArmorType[] = [
  'light',
  'heavy',
  'stone',
  'ice',
  'arcane',
  'spirit',
];

export const ATTACK_STYLE_META: Record<AttackStyle, AffinityMeta> = {
  melee: {
    label: '타격',
    icon: '⚔️',
    color: '#f59e0b',
    desc: '근접 검·도끼·둔기 타격',
    examples: '발더·카이·토르·모드레드·테라크·병영(성기사/야만전사)',
  },
  pierce: {
    label: '관통',
    icon: '🏹',
    color: '#4ade80',
    desc: '화살·저격탄 관통 사격',
    examples: '실비아·궁수·레인저·저격수',
  },
  explosive: {
    label: '폭발',
    icon: '💣',
    color: '#fb923c',
    desc: '포격·폭발 광역 충격',
    examples: '포병·빅 베르타',
  },
  magic: {
    label: '마법',
    icon: '🔮',
    color: '#c084fc',
    desc: '비전·암흑·태양·기공 마력',
    examples: '이그니스·마하드·호루스·손오공·마법사·아케인·소서러·마법학교',
  },
  elemental: {
    label: '원소',
    icon: '⚡',
    color: '#38bdf8',
    desc: '화염·전격·용암 원소 피해',
    examples: '불칸·테슬라·토르(번개 스킬)·불꽃망토·천둥흉갑',
  },
  chemical: {
    label: '화학',
    icon: '🧪',
    color: '#a3e635',
    desc: '산성·연금·독성 부식',
    examples: '브론·부식성 독병',
  },
};

export const ARMOR_TYPE_META: Record<ArmorType, AffinityMeta> = {
  light: {
    label: '경갑',
    icon: '🥋',
    color: '#86efac',
    desc: '생체·가죽 경장갑',
    examples: '고블린·석궁수·좀비·와이번·설인·해적 군주·메두사',
  },
  heavy: {
    label: '중갑',
    icon: '🛡️',
    color: '#94a3b8',
    desc: '판금·강철 중장갑',
    examples: '다크 나이트·늑대 기수·유령군주·거대 좀비·메카 군단',
  },
  stone: {
    label: '암석',
    icon: '🪨',
    color: '#d6b48a',
    desc: '바위·흑요석 거신 외피',
    examples: '흑요석 골렘·칼데라스·이그니스 거신·가고일',
  },
  ice: {
    label: '얼음',
    icon: '🧊',
    color: '#7dd3fc',
    desc: '빙결·서리 결정 장갑',
    examples: '얼음 정령·얼음산양·얼음마수·얼음비룡·설인 대왕·빙벽 거신',
  },
  arcane: {
    label: '로브',
    icon: '✨',
    color: '#e879f9',
    desc: '마력 보호막·주술 로브',
    examples: '비전 주술사·화염 사제·역병술사·마법사 군주·말가니스·레이저 포탑병',
  },
  spirit: {
    label: '영혼',
    icon: '👻',
    color: '#67e8f9',
    desc: '무형 영체 (물리 계열 면역)',
    examples: '밴시',
  },
};

export const AFFINITY_TABLE: Record<AttackStyle, Record<ArmorType, number>> = {
  melee:     { light: 1.10, heavy: 1.00, stone: 0.80, ice: 0.95, arcane: 1.30, spirit: 0.00 },
  pierce:    { light: 1.25, heavy: 0.85, stone: 0.70, ice: 0.85, arcane: 1.30, spirit: 0.00 },
  explosive: { light: 1.00, heavy: 1.10, stone: 1.25, ice: 1.25, arcane: 1.15, spirit: 0.00 },
  magic:     { light: 0.95, heavy: 1.10, stone: 0.95, ice: 0.90, arcane: 0.75, spirit: 1.30 },
  elemental: { light: 1.05, heavy: 0.90, stone: 0.95, ice: 1.30, arcane: 0.95, spirit: 1.10 },
  chemical:  { light: 1.00, heavy: 1.25, stone: 0.75, ice: 0.85, arcane: 1.20, spirit: 0.90 },
};

export function getAffinityMultiplier(
  attackStyle?: AttackStyle,
  armorType?: ArmorType,
  damageType?: DamageType,
): number {
  if (damageType === 'true' || !attackStyle || !armorType) {
    return 1.0;
  }
  return AFFINITY_TABLE[attackStyle]?.[armorType] ?? 1.0;
}

export function getAttackStyleMatchups(style: AttackStyle): {
  strong: Array<{ armor: ArmorType; mult: number }>;
  weak: Array<{ armor: ArmorType; mult: number }>;
} {
  const row = AFFINITY_TABLE[style];
  const strong: Array<{ armor: ArmorType; mult: number }> = [];
  const weak: Array<{ armor: ArmorType; mult: number }> = [];
  for (const armor of ARMOR_TYPE_ORDER) {
    const mult = row[armor];
    if (mult >= 1.15) strong.push({ armor, mult });
    else if (mult <= 0.85) weak.push({ armor, mult });
  }
  strong.sort((a, b) => b.mult - a.mult);
  weak.sort((a, b) => a.mult - b.mult);
  return { strong, weak };
}

export function getArmorTypeMatchups(armor: ArmorType): {
  weakTo: Array<{ style: AttackStyle; mult: number }>;
  resists: Array<{ style: AttackStyle; mult: number }>;
} {
  const weakTo: Array<{ style: AttackStyle; mult: number }> = [];
  const resists: Array<{ style: AttackStyle; mult: number }> = [];
  for (const style of ATTACK_STYLE_ORDER) {
    const mult = AFFINITY_TABLE[style][armor];
    if (mult >= 1.15) weakTo.push({ style, mult });
    else if (mult <= 0.85) resists.push({ style, mult });
  }
  weakTo.sort((a, b) => b.mult - a.mult);
  resists.sort((a, b) => a.mult - b.mult);
  return { weakTo, resists };
}

export function computeDamage(
  rawDamage: number,
  damageType: DamageType,
  armor: number,
  magicResist: number,
  armorPenetration = 0,
  attackStyle?: AttackStyle,
  armorType?: ArmorType,
): number {
  if (damageType === 'true') {
    return Math.max(1, Math.round(rawDamage));
  }
  const affinityMult = getAffinityMultiplier(attackStyle, armorType, damageType);
  if (affinityMult <= 0) {
    return 0;
  }
  if (damageType === 'physical') {
    const effectiveArmor = clamp(armor * (1 - armorPenetration), 0, 0.9);
    return Math.max(1, Math.round(rawDamage * (1 - effectiveArmor) * affinityMult));
  }
  const effectiveResist = clamp(magicResist, 0, 0.9);
  return Math.max(1, Math.round(rawDamage * (1 - effectiveResist) * affinityMult));
}

export function canTargetEnemy(
  domain: TargetDomain,
  enemy: EnemyInstance,
  damageType?: DamageType,
): boolean {
  if (damageType && damageType !== 'magic' && enemy.configId === 'banshee') {
    return false;
  }
  if (domain === 'both') return true;
  if (domain === 'ground') return !enemy.isFlying;
  return enemy.isFlying;
}

/**
 * Selects the enemy in range that is closest to the castle exit (highest path progress).
 */
export function findBestTarget(
  origin: Vec2,
  range: number,
  domain: TargetDomain,
  enemies: EnemyInstance[],
  damageType?: DamageType,
): EnemyInstance | null {
  let best: EnemyInstance | null = null;
  let bestRemaining = Infinity;

  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (!canTargetEnemy(domain, enemy, damageType)) continue;
    if (dist(origin, enemy.position) > range) continue;

    const remaining = enemy.totalPathLength - enemy.distanceTraveled;
    if (remaining < bestRemaining) {
      bestRemaining = remaining;
      best = enemy;
    }
  }

  return best;
}

export function findChainTargets(
  primary: EnemyInstance,
  maxTargets: number,
  jumpRadius: number,
  domain: TargetDomain,
  enemies: EnemyInstance[],
): EnemyInstance[] {
  const result: EnemyInstance[] = [primary];
  const visited = new Set<string>([primary.id]);
  let current = primary;

  while (result.length < maxTargets) {
    let next: EnemyInstance | null = null;
    let bestDist = Infinity;

    for (const candidate of enemies) {
      if (candidate.hp <= 0 || visited.has(candidate.id)) continue;
      if (!canTargetEnemy(domain, candidate)) continue;
      const d = dist(current.position, candidate.position);
      if (d <= jumpRadius && d < bestDist) {
        bestDist = d;
        next = candidate;
      }
    }

    if (!next) break;
    result.push(next);
    visited.add(next.id);
    current = next;
  }

  return result;
}
