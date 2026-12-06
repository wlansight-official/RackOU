import {
  test,
  expect,
  assertNoHorizontalOverflow,
  assertNoExternalCdnRequests,
  assertNoBrokenImages,
} from '../helpers/mobileFixtures';

test.describe('Tier 2 — Area 11: Mobile Pixel-Art UX & Asset Integrity Boundaries', () => {
  test.describe('Small Android Portrait Stress (360x740)', () => {
    test.use({ mobileViewport: { width: 360, height: 740 } });

    test('T2-UX-01: 360x740 keeps zero horizontal overflow and unobstructed BottomNav', async ({
      app,
      page,
    }) => {
      await app.gotoTitle();
      await assertNoHorizontalOverflow(page, 'title@360x740');

      await app.enterSeasonMap();
      await assertNoHorizontalOverflow(page, 'season-map@360x740');

      for (const tabId of ['nav-tab-missoes', 'nav-tab-rack', 'nav-tab-cofre', 'nav-tab-museu'] as const) {
        const box = await app.byTestId(tabId).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.y + box!.height).toBeLessThanOrEqual(741);
      }

      await app.startMission('M1', 'zen');
      await assertNoHorizontalOverflow(page, 'rack-rede@360x740');
      await app.switchLayer('energia');
      await assertNoHorizontalOverflow(page, 'rack-energia@360x740');
      await app.switchLayer('ar');
      await assertNoHorizontalOverflow(page, 'rack-ar@360x740');

      await app.openShop();
      await assertNoHorizontalOverflow(page, 'shop@360x740');
      await app.closeShopIfOpen();

      await app.openVault();
      await assertNoHorizontalOverflow(page, 'vault@360x740');

      await app.openSettings();
      await assertNoHorizontalOverflow(page, 'settings@360x740');
    });
  });

  test('T2-UX-02: Deep 26U Scrollable Rack reachability (top U26 & bottom U1 unobstructed)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    await app.tapElement(app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first());

    await app.tapSlot('A', 26);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    await expect(app.byTestId('shop-drawer')).toContainText(/U26/i);
    await app.closeShopIfOpen();

    await app.tapSlot('A', 1);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    await expect(app.byTestId('shop-drawer')).toContainText(/U1\b/i);
    await app.closeShopIfOpen();
  });

  test('T2-UX-03: Longest localized strings (PT-BR & EN-US) never clip horizontally past 390px', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    for (const lang of ['pt', 'en'] as const) {
      await app.setLanguage(lang);
      await assertNoHorizontalOverflow(page, `rack-${lang}`);

      let checkedHudChips = 0;
      for (const id of ['hud-budget', 'hud-power', 'hud-temp', 'hud-vault'] as const) {
        const el = app.byTestId(id);
        if (await el.isVisible()) {
          const box = await el.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.x + box!.width, `${id} clipped in ${lang}`).toBeLessThanOrEqual(390.5);
          checkedHudChips += 1;
        }
      }
      expect(checkedHudChips, `Expected HUD chips visible in ${lang}`).toBeGreaterThanOrEqual(3);

      await app.openSettings();
      await assertNoHorizontalOverflow(page, `settings-${lang}`);
      await app.closeSettings();
    }
  });

  test('T2-UX-04: Rapid Modal/Tab Churn Stability (zero orphaned backdrops or DOM leaks)', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    for (let i = 0; i < 5; i++) {
      await app.switchHubTab('missoes');
      await app.switchHubTab('cofre');
      await app.switchHubTab('museu');
      await app.switchHubTab('rack');
      await app.openSettings();
      await app.openTermsOfService();
      await app.closeLegalModal();
      await app.closeSettings();
    }

    await expect(app.byTestId('settings-modal')).toBeHidden();
    await expect(app.byTestId('legal-modal')).toBeHidden();
    await expect(app.byTestId('rack-workspace')).toBeVisible();
  });

  test('T2-UX-05: 100% Zero-CDN Offline Execution Verification', async ({ app, page }) => {
    const assertZeroExternal = await assertNoExternalCdnRequests(page, { blockExternal: true });

    await app.gotoTitle();
    await assertNoBrokenImages(page, 'title-offline');

    await app.startMission('M1', 'zen');
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.openSettings();
    await app.openTermsOfService();
    await app.closeLegalModal();
    await app.closeSettings();

    assertZeroExternal();
  });
});
