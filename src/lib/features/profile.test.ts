import { afterEach, describe, expect, it } from 'bun:test';
import { APP_PROFILES } from '@/types/app';
import { featureRegistry } from './registry';
import { featuresForProfile, isFeatureAvailableForProfile, isFeatureInProfile } from './profile';

afterEach(() => {
  featureRegistry.resetToDefaults();
});

describe('application profiles', () => {
  it('keeps the SaaS profile as the superset of enabled defaults', () => {
    const enabled = featureRegistry.getEnabledFeatures().map((feature) => feature.id);
    const saas = featuresForProfile('saas').map((feature) => feature.id);
    expect(new Set(saas)).toEqual(new Set(enabled));
  });

  it('narrows analytics to read-heavy features', () => {
    for (const excluded of ['workspaces', 'audit-log', 'kanban', 'chat']) {
      expect(isFeatureAvailableForProfile(excluded, 'analytics')).toBe(false);
    }
    for (const included of ['overview', 'users', 'products', 'notifications']) {
      expect(isFeatureAvailableForProfile(included, 'analytics')).toBe(true);
    }
  });

  it('keeps administration focused on tenant and audit management', () => {
    expect(isFeatureAvailableForProfile('workspaces', 'admin')).toBe(true);
    expect(isFeatureAvailableForProfile('audit-log', 'admin')).toBe(true);
    expect(isFeatureAvailableForProfile('kanban', 'admin')).toBe(false);
    expect(isFeatureAvailableForProfile('products', 'admin')).toBe(false);
  });

  it('treats features without a profile list as domain-neutral', () => {
    featureRegistry.register({
      id: 'neutral',
      name: 'Neutral',
      description: 'No profile restriction',
      category: 'core',
      enabled: true
    });
    const neutral = featureRegistry.get('neutral');
    expect(neutral).toBeTruthy();
    for (const profile of APP_PROFILES) {
      expect(isFeatureAvailableForProfile('neutral', profile)).toBe(true);
    }
    if (neutral) expect(isFeatureInProfile(neutral, 'erp')).toBe(true);
  });

  it('returns false for unknown feature ids', () => {
    expect(isFeatureAvailableForProfile('does-not-exist', 'saas')).toBe(false);
  });
});
