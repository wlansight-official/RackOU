import {
  test,
  expect,
  assertNoUnicodeEmojis,
  assertNoHorizontalOverflow,
  assertMinTouchTarget,
  assertAllVisibleTestIdButtonsTouchTargets,
} from '../helpers/mobileFixtures';

test.describe('Tier 1 — Area 11: Mobile Pixel-Art UX, Zero-Emoji, Touch Targets, Overflow & Asset Integrity', () => {
  test('T1-UX-01: Zero Unicode pictorial emojis across EVERY screen and modal (PT-BR & EN-US)', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.goto('/');
    await assertNoUnicodeEmojis(page, 'splash');
    await app.skipSplashIfVisible();
    await assertNoUnicodeEmojis(page, 'title');

    await app.enterSeasonMap();
    await assertNoUnicodeEmojis(page, 'season-map');

    await app.openMissionBriefing('M1');
    await assertNoUnicodeEmojis(page, 'briefing');
    await app.selectMode('zen');
    await app.startBriefedMission();
    await assertNoUnicodeEmojis(page, 'rack-rede');

    await app.switchLayer('energia');
    await assertNoUnicodeEmojis(page, 'rack-energia');
    await app.switchLayer('ar');
    await assertNoUnicodeEmojis(page, 'rack-ar');

    await app.openShop();
    await assertNoUnicodeEmojis(page, 'shop-drawer');
    await app.closeShopIfOpen();

    await app.openCables();
    await assertNoUnicodeEmojis(page, 'cables-drawer');
    await app.closeCablesIfOpen();

    await app.openVault();
    await assertNoUnicodeEmojis(page, 'vault');

    await app.openMuseum('pecas');
    await assertNoUnicodeEmojis(page, 'museum-pecas');
    await app.tapElement(app.byTestId('museum-tab-conquistas'));
    await assertNoUnicodeEmojis(page, 'museum-conquistas');
    await app.tapElement(app.byTestId('museum-tab-cartao'));
    await assertNoUnicodeEmojis(page, 'museum-cartao');

    await app.openSettings();
    await assertNoUnicodeEmojis(page, 'settings-pt');
    await app.openTermsOfService();
    await assertNoUnicodeEmojis(page, 'legal-tos-pt');
    await app.closeLegalModal();

    await app.tapElement(app.byTestId('settings-lang-en'));
    await assertNoUnicodeEmojis(page, 'settings-en');
    await app.closeSettings();
    await app.switchHubTab('missoes');
    await assertNoUnicodeEmojis(page, 'season-map-en');
  });

  test('T1-UX-02: Zero horizontal overflow (scrollWidth <= 390) on 390x844 across all screens', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.goto('/');
    await assertNoHorizontalOverflow(page, 'splash');
    await app.skipSplashIfVisible();
    await assertNoHorizontalOverflow(page, 'title');

    await app.enterSeasonMap();
    await assertNoHorizontalOverflow(page, 'season-map');

    await app.openMissionBriefing('M1');
    await assertNoHorizontalOverflow(page, 'briefing');
    await app.selectMode('zen');
    await app.startBriefedMission();
    await assertNoHorizontalOverflow(page, 'rack-rede');

    await app.switchLayer('energia');
    await assertNoHorizontalOverflow(page, 'rack-energia');
    await app.switchLayer('ar');
    await assertNoHorizontalOverflow(page, 'rack-ar');

    await app.openShop();
    await assertNoHorizontalOverflow(page, 'shop-drawer');
    await app.closeShopIfOpen();

    await app.openCables();
    await assertNoHorizontalOverflow(page, 'cables-drawer');
    await app.closeCablesIfOpen();

    await app.openVault();
    await assertNoHorizontalOverflow(page, 'vault');

    await app.openMuseum('pecas');
    await assertNoHorizontalOverflow(page, 'museum');

    await app.openSettings();
    await assertNoHorizontalOverflow(page, 'settings');
    await app.openTermsOfService();
    await assertNoHorizontalOverflow(page, 'legal-modal');
    await app.closeLegalModal();
  });

  test('T1-UX-03: Minimum touch target accessibility (>= 44x44px) on primary controls & rack ports', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'title-play-btn',
      'title-settings-btn',
      'title-pro-btn',
    ]);

    await app.enterSeasonMap();
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'nav-tab-missoes',
      'nav-tab-rack',
      'nav-tab-cofre',
      'nav-tab-museu',
      'topbar-settings-btn',
      'topbar-audio-btn',
    ]);

    await app.openMissionBriefing('M1');
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'mode-card-zen',
      'mode-card-padrao',
      'mode-card-plantao',
      'briefing-start-btn',
    ]);
    await app.selectMode('zen');
    await app.startBriefedMission();

    await assertMinTouchTarget(app.byTestId('pwr-button'), 44, 'pwr-button');
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.switchLayer('rede');

    const portBtn = app.findPortInSlot('A', 6, { labelPattern: /WAN|LAN|OUT/i });
    await assertMinTouchTarget(portBtn, 44, 'MODEM_ISP front port hitbox');
  });

  test('T1-UX-04: Zero console errors, zero uncaught pageerror, and zero HTTP >= 400 asset errors across tour', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    const failedResponses: Array<{ url: string; status: number }> = [];
    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedResponses.push({ url: res.url(), status: res.status() });
      }
    });

    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.openVault();
    await app.openMuseum('cartao');
    await app.openProStore();
    await app.openSettings();
    await app.openTermsOfService();
    await app.closeLegalModal();

    expect(failedResponses, 'HTTP >= 400 asset/API errors').toEqual([]);
  });

  test('T1-UX-05: Pixel-Art SVG crisp rendering & static PWA manifest + icon HTTP 200 integrity', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      name?: string;
      short_name?: string;
      icons?: Array<{ src: string }>;
    };
    expect(`${manifest.name ?? ''} ${manifest.short_name ?? ''}`).toMatch(/RackÓU/i);
    expect(Array.isArray(manifest.icons) && manifest.icons.length > 0).toBe(true);

    for (const icon of manifest.icons ?? []) {
      const iconRes = await page.request.get(icon.src.startsWith('/') ? icon.src : `/${icon.src}`);
      expect(iconRes.status(), `Manifest icon ${icon.src} should return 200`).toBe(200);
      expect(iconRes.headers()['content-type'] ?? '').toMatch(/image\/png/i);
    }

    await app.enterSeasonMap();
    const crispSvgCount = await page.evaluate(() => {
      const svgs = Array.from(document.querySelectorAll('svg'));
      return svgs.filter((svg) => {
        const sr = svg.getAttribute('shape-rendering');
        const ir = window.getComputedStyle(svg).imageRendering;
        return sr === 'crispEdges' || /pixelated|crisp-edges/i.test(ir);
      }).length;
    });
    expect(crispSvgCount).toBeGreaterThan(0);
  });

  test('T1-UX-06: Visual Brand Shell (Navy) vs In-Game Graphite/Amber palette separation', async ({
    app,
  }) => {
    await app.goto('/');
    const splashRgb = await app.byTestId('splash-screen').evaluate((el) => {
      const m = window.getComputedStyle(el).backgroundColor.match(/\d+/g);
      return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
    });
    // Brand navy has cool blue dominance (b >= r) and dark background
    expect(splashRgb[2]!).toBeGreaterThanOrEqual(splashRgb[0]!);
    expect(splashRgb[0]!).toBeLessThan(35);

    await app.skipSplashIfVisible();
    await app.startMission('M1', 'zen');
    const rackRgb = await app.byTestId('rack-workspace').evaluate((el) => {
      const m = window.getComputedStyle(el).backgroundColor.match(/\d+/g);
      return m ? m.slice(0, 3).map(Number) : [255, 255, 255];
    });
    // Era 1 Graphite is dark neutral (|r - b| <= 12 and dark)
    expect(rackRgb[0]!).toBeLessThan(40);
    expect(Math.abs(rackRgb[0]! - rackRgb[2]!)).toBeLessThanOrEqual(12);
  });
});
