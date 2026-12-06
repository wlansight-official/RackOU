import { test, expect } from '../helpers/mobileFixtures';
import { buildTamperedSaveJson } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 9: Settings, Legal, i18n & Save Backup Boundaries', () => {
  test('T2-SET-01: Malformed / corrupt JSON upload to settings-import-save-input is rejected safely without data loss', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    const vaultBefore = (await app.readHud()).vaultValue;
    expect(vaultBefore).toBeGreaterThan(0);

    await app.openSettings();
    await app.importSaveJson('{corrupted-json!!!', 'corrupt.json');
    await expect(app.byTestId('settings-modal')).toBeVisible();

    await app.importSaveJson('{}', 'empty.json');
    await app.closeSettings();

    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(vaultBefore);
    await expect(app.missionNode('M2')).toBeEnabled();
  });

  test('T2-SET-02: Tampered JSON save (negative Vault & __proto__ payload) is sanitized or rejected cleanly', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    const validExport = await app.exportSaveJson();
    const tampered = buildTamperedSaveJson(validExport);

    await app.openSettings();
    await app.importSaveJson(tampered, 'tampered.json');
    await app.closeSettings();

    const isPolluted = await page.evaluate(() => {
      const probe: Record<string, unknown> = {};
      return probe['polluted'] !== undefined;
    });
    expect(isPolluted).toBe(false);

    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBeGreaterThanOrEqual(0);
  });

  test('T2-SET-03: Reset Campaign Cancel preserves state; Confirm wipes campaign while keeping IAP entitlements', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.openProStoreFromTitle();
    await app.buySku('rackou_pack_cables_neon');

    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    const vaultBefore = (await app.readHud()).vaultValue;
    expect(vaultBefore).toBeGreaterThan(0);

    // 1. Cancel Reset -> preserves Vault & M2 unlock
    await app.cancelResetCampaign();
    expect((await app.readHud()).vaultValue).toBe(vaultBefore);
    await expect(app.missionNode('M2')).toBeEnabled();

    // 2. Confirm Reset -> wipes campaign & Vault, preserves cosmetic IAP
    await app.resetCampaign();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(0);

    await app.openProStore();
    await expect(app.skuBuyButton('rackou_pack_cables_neon')).toBeDisabled().catch(async () => {
      await expect(app.skuBuyButton('rackou_pack_cables_neon')).toContainText(/ativo|owned|comprado|✓/i);
    });
  });

  test('T2-SET-04: settings-filter-crt is locked for free users and toggles visual filter only when entitled', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    const crtToggle = app.byTestId('settings-filter-crt');
    await expect(crtToggle).toBeDisabled();
    await app.closeSettings();

    await app.unlockSysAdminProViaUI();
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    await expect(crtToggle).toBeEnabled();
    await app.toggleCrtFilter();
    await app.closeSettings();

    const hasCrtClass = await page.evaluate(() => {
      const rootHtml = document.documentElement.className + ' ' + document.body.className;
      const crtAttr =
        document.documentElement.getAttribute('data-filter') ??
        document.body.getAttribute('data-filter') ??
        document.querySelector('[data-filter="crt"], .filter-crt, .crt-active')?.className ??
        '';
      return /crt/i.test(rootHtml + ' ' + crtAttr);
    });
    expect(hasCrtClass).toBe(true);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    const persistedCrt = await page.evaluate(() => {
      const rootHtml = document.documentElement.className + ' ' + document.body.className;
      const crtAttr =
        document.documentElement.getAttribute('data-filter') ??
        document.body.getAttribute('data-filter') ??
        document.querySelector('[data-filter="crt"], .filter-crt, .crt-active')?.className ??
        '';
      return /crt/i.test(rootHtml + ' ' + crtAttr);
    });
    expect(persistedCrt).toBe(true);
  });

  test('T2-SET-05: Rapid PT-BR <-> EN-US switching mid-mission preserves active rack state & cables', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);

    await app.openSettings();
    await app.tapElement(app.byTestId('settings-lang-en'));
    await app.tapElement(app.byTestId('settings-lang-pt'));
    await app.tapElement(app.byTestId('settings-lang-en'));
    await app.closeSettings();

    await expect(app.byTestId('rack-workspace')).toBeVisible();
    await expect(app.slotLocator('A', 6)).toContainText(/MODEM/i);
    await expect(app.slotLocator('A', 1)).toContainText(/PDU/i);
    expect((await app.readHud()).powerWatts).toBe(50);
    expect((await app.readHud()).budgetValue).toBe(1350);
  });
});
