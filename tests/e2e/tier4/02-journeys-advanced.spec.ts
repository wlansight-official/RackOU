import {
  test,
  expect,
  assertNoAdBannersOrInterstitials,
} from '../helpers/mobileFixtures';
import { decodePngBuffer, countDistinctSampledColors } from '../helpers/pngInspector';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 4 — Real-World Advanced Player Journeys', () => {
  test('T4-04 (Journey 4): Ethical Monetization & SysAdmin Pro Journey (Zero Banners -> Ad Hint -> 2x Ad -> Pro Upgrade -> Restore)', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    // 1. Free user tour confirming zero banners/interstitials everywhere
    await app.goto('/');
    await assertNoAdBannersOrInterstitials(page, 'splash');
    await app.skipSplashIfVisible();
    await assertNoAdBannersOrInterstitials(page, 'title');
    await app.enterSeasonMap();
    await assertNoAdBannersOrInterstitials(page, 'season-map');

    // 2. Opt-in penalty-free Ad Hint + M1 5/5 S + 2x Rewarded Ad payout
    await app.startMission('M1', 'zen');
    await assertNoAdBannersOrInterstitials(page, 'rack');
    await app.requestAdHint();
    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toBe('S');

    await app.claim2xAdPayout();
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(audit.payoutValue * 2);

    // 3. Upgrade to SysAdmin Pro & verify all Pro invariants
    await app.unlockSysAdminProViaUI();

    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();

    await app.openSettings();
    await expect(app.byTestId('settings-filter-crt')).toBeEnabled();
    await app.toggleCrtFilter();
    await app.restorePurchasesInSettings();
    await app.closeSettings();

    // Verify M2 has +20% headroom (4000 -> 4800) and Rewarded Ad hint is hidden
    await app.gotoTitle();
    await app.startMission('M2', 'zen');
    expect((await app.readHud()).budgetValue).toBe(4800);
    await expect(app.byTestId('btn-ad-hint')).toBeHidden();

    // Restore idempotency & reload survival
    await app.openProStore();
    await app.restorePurchasesInStore();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T4-05 (Journey 5): Dual-Rack AI Frontier Crisis Journey (M8 Hot-Swap & M10 26U Liquid-Cooled Valve Tap -> Free Sandbox)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M9', sysadminPro: false });

    // M8 Sub-Journey: Dual-Rack 24U + 2x 100G Inter-Rack + Hot-Swap Crisis
    await app.startMission('M8', 'padrao');
    await expect(app.byTestId('rack-tab-A')).toBeVisible();
    await expect(app.byTestId('rack-tab-B')).toBeVisible();
    await app.assembleM8DualRackBuild();
    await app.triggerPowerTest();
    await app.waitForStressOverlay();
    await app.tapCrisisHotSwap(35_000);
    const m8Audit = await app.waitForBoltsRevealComplete(3_000);
    expect(m8Audit.bolts).toBeGreaterThanOrEqual(1);
    await app.proceedToNextMission();

    // M10 Sub-Journey: Dual-Rack 26U + 6x GPU + 2x CDU Liquid Cooling + IB400G + Pressure Valve Crisis
    await app.startMission('M10', 'padrao');
    await expect(app.slotLocator('A', 26)).toBeAttached();
    await app.assembleM10DualRackBuild();
    expect((await app.readHud()).tempC).toBeLessThanOrEqual(50);

    await app.triggerPowerTest();
    await app.waitForStressOverlay();
    await app.tapCrisisValve(6, 35_000);
    const m10Audit = await app.waitForBoltsRevealComplete(3_000);
    expect(m10Audit.bolts).toBeGreaterThanOrEqual(1);
    await app.proceedToNextMission();

    // Free Sandbox unlocked without Pro!
    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T4-06 (Journey 6): Sandbox Builder & Free Shareable Rack Card PNG Export Journey', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // 1. Free Rack Card PNG export works for non-Pro users (zero paywall)
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openMuseum('cartao');

    const freeExport = await app.exportRackCardPng();
    expect(freeExport.filename.toLowerCase()).toMatch(/\.png$/);
    const freePng = decodePngBuffer(freeExport.buffer);
    expect(freePng.width).toBeGreaterThanOrEqual(300);
    expect(freePng.height).toBeGreaterThanOrEqual(300);
    expect(countDistinctSampledColors(freePng, 8)).toBeGreaterThan(4);

    // 2. Unlock Sandbox via M10 completion (free path) and build a custom Era 5 rack
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M10', sysadminPro: false });
    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();

    const btn26u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first();
    if (await btn26u.isVisible()) {
      await app.tapElement(btn26u);
    }

    await app.installPartAtEmptySlot('A', 1, 'CDU_LIQ_3U');
    await app.installPartAtEmptySlot('A', 4, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 18, 'PDU_AI_12K');
    await app.installPartAtEmptySlot('A', 25, 'SWITCH_IB400');

    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 4, { labelPattern: /IB|400G|NIC/i, portIndex: 0 }, 'A', 25, {
      labelPattern: /IB|400G/i,
      portIndex: 0,
    });
    await app.wireRearPower('A', 4, 18, 0, /PSU-A|PSU/i);
    await app.wireRearPower('A', 25, 18, 1, /PSU-A|PSU/i);
    await app.wireRearPower('A', 1, 18, 2, /PSU|IN/i);
    await app.wireLiquidHose('A', 1, 4, 0);

    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toContainText(/°C/);

    // 3. Re-export Rack Card PNG from Museum after building custom rack
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openMuseum('cartao');
    const postBuildExport = await app.exportRackCardPng();
    const postBuildPng = decodePngBuffer(postBuildExport.buffer);
    expect(postBuildPng.width).toBeGreaterThanOrEqual(300);
    expect(postBuildPng.height).toBeGreaterThanOrEqual(300);
    expect(countDistinctSampledColors(postBuildPng, 8)).toBeGreaterThan(4);
  });
});
