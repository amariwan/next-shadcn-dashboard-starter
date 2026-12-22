import type { ExtensionPointId } from './types';

export type ExtensionSource = 'foundation' | 'module' | 'app';

export interface ExtensionContribution<T = unknown> {
  point: ExtensionPointId;
  id: string;
  value: T;
  source: ExtensionSource;
  moduleId?: string;
  order?: number;
}

export interface ResolvedExtension<T = unknown> {
  point: ExtensionPointId;
  id: string;
  value: T;
  winner: ExtensionSource;
  moduleId?: string;
  shadowed: Array<{ source: ExtensionSource; moduleId?: string }>;
}

const SOURCE_RANK: Record<ExtensionSource, number> = {
  foundation: 0,
  module: 1,
  app: 2
};

/**
 * Deterministic precedence: app > module > foundation. Within the same source
 * rank, a lower `order` wins, then module id, then contribution id. Every
 * shadowed contribution is reported so overrides stay visible.
 */
export function resolveExtensions<T>(
  point: ExtensionPointId,
  contributions: ReadonlyArray<ExtensionContribution<T>>
): Array<ResolvedExtension<T>> {
  const byId = new Map<string, Array<ExtensionContribution<T>>>();
  for (const contribution of contributions) {
    if (contribution.point !== point) continue;
    const list = byId.get(contribution.id) ?? [];
    list.push(contribution);
    byId.set(contribution.id, list);
  }

  const resolved: Array<ResolvedExtension<T>> = [];
  for (const [id, list] of byId) {
    const sorted = [...list].toSorted(compareContributions);
    const winner = sorted[0];
    if (!winner) continue;
    resolved.push({
      point,
      id,
      value: winner.value,
      winner: winner.source,
      ...(winner.moduleId ? { moduleId: winner.moduleId } : {}),
      shadowed: sorted.slice(1).map((entry) => ({
        source: entry.source,
        ...(entry.moduleId ? { moduleId: entry.moduleId } : {})
      }))
    });
  }
  return resolved.toSorted((a, b) => a.id.localeCompare(b.id));
}

function compareContributions<T>(a: ExtensionContribution<T>, b: ExtensionContribution<T>): number {
  const rank = SOURCE_RANK[b.source] - SOURCE_RANK[a.source];
  if (rank !== 0) return rank;
  const order = (a.order ?? 0) - (b.order ?? 0);
  if (order !== 0) return order;
  const moduleId = (a.moduleId ?? '').localeCompare(b.moduleId ?? '');
  if (moduleId !== 0) return moduleId;
  return a.id.localeCompare(b.id);
}
