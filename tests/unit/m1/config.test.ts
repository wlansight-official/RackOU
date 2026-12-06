import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  APP_CONFIG,
  getActiveAdMobConfig,
  getAllSkus,
  getFormattedVersion,
} from '../../../src/config/appConfig';

const ROOT = resolve(__dirname, '../../..');

describe('M1 Single-Source Configuration', () => {
  it('loads app.config.json with expected provisional studio, packageId, and version', () => {
    const raw = JSON.parse(readFileSync(resolve(ROOT, 'app.config.json'), 'utf8'));
    expect(APP_CONFIG.appName).toBe('RackÓU');
    expect(APP_CONFIG.studioName).toBe('WLAN Sight');
    expect(APP_CONFIG.supportEmail).toBe('support@wlansight.com');
    expect(APP_CONFIG.packageId).toBe('com.wlansight.rackou');
    expect(APP_CONFIG.versionName).toBe('1.0.0');
    expect(APP_CONFIG.versionCode).toBe(1);
    expect(APP_CONFIG).toEqual(raw);
  });

  it('defaults AdMob configuration to Google official test IDs', () => {
    const active = getActiveAdMobConfig();
    expect(active.isTestMode).toBe(true);
    expect(active.appId).toBe('ca-app-pub-3940256099942544~3347511713');
    expect(active.rewardedUnitId).toBe('ca-app-pub-3940256099942544/5224354917');
    expect(APP_CONFIG.admob.useProductionIds).toBe(false);
  });

  it('formats version string and exposes all 3 Play Billing SKUs', () => {
    expect(getFormattedVersion()).toBe('v1.0.0 (1)');
    const skus = getAllSkus();
    expect(skus).toHaveLength(3);
    expect(skus.map((s) => s.id)).toEqual([
      'rackou_sysadmin_pro',
      'rackou_pack_cables_neon',
      'rackou_theme_retro',
    ]);
    for (const sku of skus) {
      expect(sku.priceBRL.startsWith('R$')).toBe(true);
      expect(sku.priceUSD.startsWith('$')).toBe(true);
    }
  });

  it('keeps package.json, capacitor.config.ts, and manifest.webmanifest synced idempotently', () => {
    const firstOut = execFileSync('node', [resolve(ROOT, 'scripts/sync-config.mjs')], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const secondOut = execFileSync('node', [resolve(ROOT, 'scripts/sync-config.mjs')], {
      cwd: ROOT,
      encoding: 'utf8',
    });

    expect(firstOut).toContain('[sync-config] done');
    expect(secondOut).toContain('(0 updated,');

    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('rackou');
    expect(pkg.version).toBe(APP_CONFIG.versionName);

    const capTs = readFileSync(resolve(ROOT, 'capacitor.config.ts'), 'utf8');
    expect(capTs).toContain(`appId: '${APP_CONFIG.packageId}'`);
    expect(capTs).toContain(`appName: '${APP_CONFIG.appName}'`);

    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.name).toBe(APP_CONFIG.appName);
    expect(manifest.short_name).toBe(APP_CONFIG.appName);
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
  });
});
