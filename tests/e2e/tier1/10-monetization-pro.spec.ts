import { test, expect, assertNoAdBannersOrInterstitials } from '../helpers/mobileFixtures';

test.describe('Tier 1 — Area 10: Ethical Monetization & Pro Store', () => {
  test('T1-MON-01: Pro Store displays all 3 launch SKUs with localized prices, cosmetic disclosures, and Restore button', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openProStoreFromTitle();

    const store = app.byTestId('pro-store-screen');
    await expect(app.skuBuyButton('rackou_sysadmin_pro')).toBeVisible();
    await expect(app.skuBuyButton('rackou_pack_cables_neon')).toBeVisible();
    await expect(app.skuBuyButton('rackou_theme_retro')).toBeVisible();
    await expect(app.byTestId('iap-restore-btn')).toBeVisible();

    const ptText = await store.innerText();
    expect(ptText).toMatch(/19[.,]90/);
    expect(ptText).toMatch(/4[.,]90/);
    expect(ptText).toMatch(/9[.,]90/);
    expect(ptText).toMatch(/cosmétic|sem vantagem|estétic/i);

    await app.gotoTitle();
    await app.setLanguage('en');
    await app.openProStoreFromTitle();
    const enText = await store.innerText();
    expect(enText).toMatch(/\$3\.99/);
    expect(enText).toMatch(/\$0\.99/);
    expect(enText).toMatch(/\$1\.99/);
    expect(enText).toMatch(/cosmetic|no competitive/i);
  });

  test('T1-MON-02: Purchasing SysAdmin Pro activates all 4 perks (+20% budget, Sandbox, CRT filter, No Ads)', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();

    // 1. Sandbox unlocked
    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();

    // 2. CRT filter enabled in Settings
    await app.openSettings();
    await expect(app.byTestId('settings-filter-crt')).toBeEnabled();
    await app.toggleCrtFilter();
    await app.closeSettings();

    // 3. M1 +20% headroom (1800 -> 2160) & 4. No Rewarded Ad button
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    expect((await app.readHud()).budgetValue).toBe(2160);
    await expect(app.byTestId('btn-ad-hint')).toBeHidden();

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T1-MON-03: Opt-in Rewarded Ad 2x Payout (audit-2x-ad-btn) doubles mission Vault reward once', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    const audit = await app.completeM1ViaUI('zen');
    expect(audit.payoutValue).toBe(1470);

    const ad2xBtn = app.byTestId('audit-2x-ad-btn');
    await expect(ad2xBtn).toBeVisible();
    await expect(ad2xBtn).toBeEnabled();

    await app.claim2xAdPayout();
    await expect(ad2xBtn).toBeDisabled().catch(async () => {
      await expect(ad2xBtn).toBeHidden();
    });

    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(audit.payoutValue * 2);
  });

  test('T1-MON-04: Purchasing cosmetic SKUs (Cabos Neon, Tema Retrô) persists ownership without gameplay advantage', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.openProStoreFromTitle();

    await app.buySku('rackou_pack_cables_neon');
    await app.buySku('rackou_theme_retro');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.openProStoreFromTitle();

    await expect(app.skuBuyButton('rackou_pack_cables_neon')).toBeDisabled().catch(async () => {
      await expect(app.skuBuyButton('rackou_pack_cables_neon')).toContainText(/ativo|owned|comprado|✓/i);
    });
    await expect(app.skuBuyButton('rackou_theme_retro')).toBeDisabled().catch(async () => {
      await expect(app.skuBuyButton('rackou_theme_retro')).toContainText(/ativo|owned|comprado|✓/i);
    });

    // Zero pay-to-win stat boost on M1 budget
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    expect((await app.readHud()).budgetValue).toBe(1800);
  });

  test('T1-MON-05: Restore Purchases works from both Pro Store (iap-restore-btn) and Settings (settings-restore-btn)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();

    await app.restorePurchasesInStore();
    await expect(app.byTestId('pro-store-screen')).toBeVisible();

    await app.gotoTitle();
    await app.openSettingsFromTitle();
    await app.restorePurchasesInSettings();
    await expect(app.byTestId('settings-modal')).toBeVisible();
    await app.closeSettings();

    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T1-MON-06: Ethical Monetization Compliance — Zero banners, zero forced interstitials, zero energy timers across all screens', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.goto('/');
    await assertNoAdBannersOrInterstitials(page, 'splash');
    await app.skipSplashIfVisible();
    await assertNoAdBannersOrInterstitials(page, 'title');

    await app.enterSeasonMap();
    await assertNoAdBannersOrInterstitials(page, 'season-map');

    await app.openMissionBriefing('M1');
    await assertNoAdBannersOrInterstitials(page, 'briefing');
    await app.selectMode('zen');
    await app.startBriefedMission();
    await assertNoAdBannersOrInterstitials(page, 'rack-workspace');

    await app.openShop();
    await assertNoAdBannersOrInterstitials(page, 'shop-drawer');
    await app.closeShopIfOpen();

    await app.openCables();
    await assertNoAdBannersOrInterstitials(page, 'cables-drawer');
    await app.closeCablesIfOpen();

    await app.openVault();
    await assertNoAdBannersOrInterstitials(page, 'vault-screen');

    await app.openMuseum('pecas');
    await assertNoAdBannersOrInterstitials(page, 'museum-screen');

    await app.openSettings();
    await assertNoAdBannersOrInterstitials(page, 'settings-modal');
  });
});
