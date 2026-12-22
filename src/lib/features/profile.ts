import { featureRegistry } from './registry';
import type { DashboardFeature } from './types';
import type { AppProfile } from '@/types/app';

/**
 * Profile membership is declared on the feature itself. A feature without
 * `profiles` is domain-neutral and available everywhere.
 */
export function isFeatureInProfile(
  feature: DashboardFeature<unknown>,
  profile: AppProfile
): boolean {
  return !feature.profiles || feature.profiles.length === 0 || feature.profiles.includes(profile);
}

export function isFeatureAvailableForProfile(
  featureId: string,
  profile: AppProfile,
  registry = featureRegistry
): boolean {
  const feature = registry.get(featureId);
  return feature ? isFeatureInProfile(feature, profile) : false;
}

export function featuresForProfile(
  profile: AppProfile,
  context?: Parameters<typeof featureRegistry.getEnabledFeatures>[0]
): DashboardFeature<unknown>[] {
  return featureRegistry
    .getEnabledFeatures(context)
    .filter((feature) => isFeatureInProfile(feature, profile));
}
