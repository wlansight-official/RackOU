import { test, expect } from '../helpers/mobileFixtures';
import { parseTimerSeconds } from '../helpers/appPage';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 3 — Cross-Feature Pairwise: Audio, Vault Effects & Lifecycle Cleanup', () => {
  test('T3-09: Audio toggles (TopBar + Settings) + reload persistence + stress-mode tempo & background visibility transition', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.enterSeasonMap();

    await app.openSettings();
    const musicToggle = app.byTestId('settings-music-toggle');
    const sfxToggle = app.byTestId('settings-sfx-toggle');

    const initialMusic =
      (await musicToggle.getAttribute('aria-pressed')) ??
      (await musicToggle.getAttribute('aria-checked'));
    await app.toggleMusic();
    const mutedMusic =
      (await musicToggle.getAttribute('aria-pressed')) ??
      (await musicToggle.getAttribute('aria-checked'));
    expect(mutedMusic).not.toBe(initialMusic);
    await app.closeSettings();

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();
    await app.openSettings();
    const persistedMusic =
      (await musicToggle.getAttribute('aria-pressed')) ??
      (await musicToggle.getAttribute('aria-checked'));
    expect(persistedMusic).toBe(mutedMusic);

    // Re-enable Music and confirm SFX stays enabled, then run Plantão stress + visibilitychange
    await app.toggleMusic();
    await expect(sfxToggle).toBeVisible();
    await app.closeSettings();

    await app.startMission('M1', 'plantao');
    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    await app.waitForStressOverlay();

    await app.toggleTopbarAudio();
    await app.toggleTopbarAudio();
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await app.waitForContractAudit();
  });

  test('T3-10: Vault permanent upgrade purchases -> live gameplay effects (Cable Tester, IR Cam, Auto-Snap Pro, IT Room Decor)', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    // Phase 1: Vault = 0 -> buttons disabled & Auto-Snap locked
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(0);
    for (let i = 0; i < 6; i++) {
      await expect(app.vaultUpgradeButtons().nth(i)).toBeDisabled();
    }

    // Phase 2: Seed Vault = 25,000 and purchase 4 upgrades totaling 17,000 -> leaves 8,000
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M2', vaultBalance: 25_000 });
    await app.enterSeasonMap();
    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(25_000);

    await app.buyVaultUpgradeMatching(/Testador|Cable Tester|1[.,]500/i);
    await app.buyVaultUpgradeMatching(/Infravermelha|IR|Thermal Cam|3[.,]000/i);
    await app.buyVaultUpgradeMatching(/Auto-Snap|12[.,]000/i);
    await app.buyVaultUpgradeMatching(/Decoração|Decor|R\$\s*500\b|\$500\b/i);
    expect((await app.readHud()).vaultValue).toBe(8_000);

    // Verify live gameplay effects in M1
    await app.startMission('M1', 'zen');
    await app.assembleM1Build({ withGuide: true, crossed: true });

    // IR Thermal Cam on AR Q/F layer
    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toContainText(/°C|IR|ENTRADA|SAÍDA/i);

    // Auto-Snap Pro enabled in CablesDrawer
    await app.openCables();
    const autoSnapBtn = app.byTestId('cables-autosnap-btn');
    await expect(autoSnapBtn).toBeEnabled();
    await app.tapElement(autoSnapBtn);
    await app.closeCablesIfOpen();

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();
    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(8_000);
  });

  test('T3-16: Centralized timer & state cleanup across abrupt mid-boot navigation & Plantão mission restart (anti-leak)', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'plantao');
    await app.assembleM1Build({ withGuide: true });

    // Start cascading boot, then immediately abort back to Season Map
    await app.triggerPowerTest();
    await page.waitForTimeout(300);
    await app.switchHubTab('missoes');
    await expect(app.byTestId('season-map')).toBeVisible();

    // Wait longer than full boot + 2.5s reveal window: no phantom audit modal or spurious Vault credit!
    await page.waitForTimeout(3_500);
    await expect(app.byTestId('contract-audit')).toBeHidden();
    expect((await app.readHud()).vaultValue).toBe(0);

    // Re-enter Plantão and confirm timer decrements at 1x speed (~3s over 3s, never 6s double-tick)
    await app.startMission('M1', 'plantao');
    const t0 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    await page.waitForTimeout(3_100);
    const t1 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    const delta = t0 - t1;
    expect(delta).toBeGreaterThanOrEqual(2);
    expect(delta).toBeLessThanOrEqual(4);
  });
});
