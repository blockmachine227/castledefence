import type { DamageType, EnemyInstance, TargetDomain, Vec2 } from '../types';
import { clamp, dist } from './math';

export function computeDamage(
  rawDamage: number,
  damageType: DamageType,
  armor: number,
  magicResist: number,
  armorPenetration = 0,
): number {
  if (damageType === 'true') {
    return Math.max(1, Math.round(rawDamage));
  }
  if (damageType === 'physical') {
    const effectiveArmor = clamp(armor * (1 - armorPenetration), 0, 0.9);
    return Math.max(1, Math.round(rawDamage * (1 - effectiveArmor)));
  }
  const effectiveResist = clamp(magicResist, 0, 0.9);
  return Math.max(1, Math.round(rawDamage * (1 - effectiveResist)));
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
