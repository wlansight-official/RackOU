import { describe, expect, it } from 'vitest';
import { CATALOG_LIST } from '../../../src/data/catalog';
import {
  EN_US,
  FORBIDDEN_EMOJI_REGEX,
  formatMoney,
  type I18nKey,
  PT_BR,
  t,
} from '../../../src/data/i18n';
import { MISSIONS } from '../../../src/data/missions';
import { ACHIEVEMENTS, MUSEUM_RELICS } from '../../../src/data/museum';
import { VAULT_UPGRADES } from '../../../src/data/vaultShop';

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('M1 Bilingual i18n (PT-BR / EN-US), Zero-Emoji Policy & Legal Texts', () => {
  it('enforces 100% key parity, non-empty values, and placeholder parity between PT-BR and EN-US', () => {
    const ptKeys = Object.keys(PT_BR).sort() as I18nKey[];
    const enKeys = Object.keys(EN_US).sort() as I18nKey[];

    expect(enKeys).toEqual(ptKeys);

    for (const key of ptKeys) {
      const ptVal = PT_BR[key];
      const enVal = EN_US[key];
      expect(ptVal.trim().length, `PT_BR["${key}"] empty`).toBeGreaterThan(0);
      expect(enVal.trim().length, `EN_US["${key}"] empty`).toBeGreaterThan(0);
      expect(extractPlaceholders(enVal), `Placeholder mismatch for "${key}"`).toEqual(
        extractPlaceholders(ptVal),
      );
    }
  });

  it('strictly forbids ANY Unicode emoji across every PT-BR and EN-US string', () => {
    // Sanity check the regex itself catches common emojis while allowing technical symbols
    expect(FORBIDDEN_EMOJI_REGEX.test('🔥')).toBe(true);
    expect(FORBIDDEN_EMOJI_REGEX.test('⚡')).toBe(true);
    expect(FORBIDDEN_EMOJI_REGEX.test('⚙️')).toBe(true);
    expect(FORBIDDEN_EMOJI_REGEX.test('⚠️')).toBe(true);
    expect(FORBIDDEN_EMOJI_REGEX.test('✅')).toBe(true);
    expect(FORBIDDEN_EMOJI_REGEX.test('RackÓU · 50°C ≤ 75°C ✓ × → Δ')).toBe(false);

    for (const [key, val] of Object.entries(PT_BR)) {
      expect(FORBIDDEN_EMOJI_REGEX.test(val), `Emoji found in PT_BR["${key}"]: ${val}`).toBe(false);
    }
    for (const [key, val] of Object.entries(EN_US)) {
      expect(FORBIDDEN_EMOJI_REGEX.test(val), `Emoji found in EN_US["${key}"]: ${val}`).toBe(false);
    }
  });

  it('resolves every catalog, mission, vault, museum, and achievement i18n key in both locales', () => {
    const referencedKeys: string[] = [];

    for (const part of CATALOG_LIST) {
      referencedKeys.push(part.nameKey, part.roleKey, part.descKey);
    }
    for (const mission of MISSIONS) {
      referencedKeys.push(
        mission.titleKey,
        mission.clientKey,
        mission.storyKey,
        mission.stressEvent.titleKey,
        mission.stressEvent.descKey,
        ...mission.objectiveKeys,
      );
    }
    for (const upg of VAULT_UPGRADES) {
      referencedKeys.push(upg.nameKey, upg.effectKey);
      if (upg.tiers) {
        for (const tier of upg.tiers) {
          referencedKeys.push(tier.nameKey, tier.descKey);
        }
      }
    }
    for (const relic of MUSEUM_RELICS) {
      referencedKeys.push(relic.nameKey, relic.loreKey, relic.unlockHintKey);
    }
    for (const ach of ACHIEVEMENTS) {
      referencedKeys.push(ach.nameKey, ach.descKey);
    }

    const ptMap = PT_BR as Record<string, string>;
    const enMap = EN_US as Record<string, string>;
    for (const key of referencedKeys) {
      expect(ptMap[key], `Missing PT_BR key: ${key}`).toBeDefined();
      expect(enMap[key], `Missing EN_US key: ${key}`).toBeDefined();
    }
  });

  it('interpolates parameters and formats currency cleanly in PT-BR and EN-US', () => {
    expect(t('pt-BR', 'app.versionFormat', { version: '1.0.0', code: 1 })).toBe('v1.0.0 (Build 1)');
    expect(t('en-US', 'map.progress', { done: 4 })).toBe('4/10 MISSIONS');
    expect(formatMoney(1800, 'pt-BR')).toBe('R$ 1.800');
    expect(formatMoney(1800, 'en-US')).toBe('$1,800');
    expect(formatMoney(-250, 'pt-BR')).toBe('-R$ 250');
    expect(formatMoney(-250, 'en-US')).toBe('-$250');
  });

  it('includes mandatory Terms of Service and Privacy Policy clauses in both locales', () => {
    for (const locale of ['pt-BR', 'en-US'] as const) {
      const tos = `${t(locale, 'legal.tos.draftNotice')}\n${t(locale, 'legal.tos.body')}`;
      const privacy = `${t(locale, 'legal.privacy.draftNotice')}\n${t(locale, 'legal.privacy.body')}`;

      for (const required of ['RackÓU', 'WLAN Sight', 'support@wlansight.com', 'Google Play Billing', 'AdMob']) {
        expect(tos, `${locale} ToS missing "${required}"`).toContain(required);
        expect(privacy, `${locale} Privacy missing "${required}"`).toContain(required);
      }

      // Virtual currency non-monetary disclaimer in ToS
      expect(tos.toLowerCase()).toMatch(/valor monetário|monetary value/);
      // Draft notice present in both
      expect(t(locale, 'legal.tos.draftNotice').toLowerCase()).toMatch(/modelo inicial|draft template/);
      expect(t(locale, 'legal.privacy.draftNotice').toLowerCase()).toMatch(/modelo inicial|draft template/);
      // LGPD + GDPR + UMP in Privacy Policy
      expect(privacy).toContain('LGPD');
      expect(privacy).toContain('GDPR');
      expect(privacy).toContain('UMP');
    }
  });
});
