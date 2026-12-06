import { test, expect } from '../helpers/mobileFixtures';

test.describe('Tier 1 — Area 1: Splash (Mini-Rack) & Title Screen', () => {
  test('T1-SPL-01: Splash renders animated 4-slot mini-rack & modes preview in dark brand navy palette', async ({
    app,
    page,
  }) => {
    await app.goto('/');

    const splash = app.byTestId('splash-screen');
    const miniRack = app.byTestId('splash-mini-rack');
    const skipBtn = app.byTestId('splash-skip-btn');

    await expect(splash).toBeVisible();
    await expect(miniRack).toBeVisible();
    await expect(skipBtn).toBeVisible();

    const rackBox = await miniRack.boundingBox();
    expect(rackBox).not.toBeNull();
    expect(rackBox!.width).toBeGreaterThanOrEqual(80);
    expect(rackBox!.height).toBeGreaterThanOrEqual(80);

    const splashText = await splash.innerText();
    expect(splashText).toMatch(/Zen|Padrão|Standard|Plantão|On-Call|Campanha|Campaign|Sandbox/i);

    const bgRgb = await splash.evaluate((el) => {
      const style = window.getComputedStyle(el);
      const match = style.backgroundColor.match(/\d+/g);
      return match ? match.slice(0, 3).map(Number) : [255, 255, 255];
    });
    expect(bgRgb[0]!).toBeLessThan(30);
    expect(bgRgb[1]!).toBeLessThan(35);
    expect(bgRgb[2]!).toBeLessThan(45);
    expect(page.viewportSize()?.width).toBe(390);
  });

  test('T1-SPL-02: Splash auto-transitions to Title Screen with loaded official RackÓU logo hero', async ({
    app,
  }) => {
    await app.goto('/');
    await expect(app.byTestId('splash-screen')).toBeVisible();

    // Do NOT click skip; verify automatic transition into Title Screen
    await expect(app.byTestId('title-screen')).toBeVisible({ timeout: 10_000 });
    await expect(app.byTestId('splash-screen')).toBeHidden();

    const logo = app.byTestId('title-logo');
    await expect(logo).toBeVisible();
    const logoBox = await logo.boundingBox();
    expect(logoBox).not.toBeNull();
    expect(logoBox!.width).toBeGreaterThan(60);
    expect(logoBox!.height).toBeGreaterThan(40);

    const imgLoaded = await logo.evaluate((el) => {
      const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
      if (img) {
        return img.complete && img.naturalWidth > 0;
      }
      const svg = el.tagName === 'SVG' ? el : el.querySelector('svg');
      return svg !== null && svg.getBoundingClientRect().width > 60;
    });
    expect(imgLoaded).toBe(true);
    await expect(app.byTestId('title-screen')).toContainText(/RackÓU/i);
  });

  test('T1-SPL-03: Skip button bypasses Splash immediately and reveals all 6 Title CTAs', async ({
    app,
  }) => {
    await app.goto('/');
    const skipBtn = app.byTestId('splash-skip-btn');
    await expect(skipBtn).toBeVisible();
    await skipBtn.tap();

    await expect(app.byTestId('title-screen')).toBeVisible({ timeout: 1_500 });
    await expect(app.byTestId('title-play-btn')).toBeVisible();
    await expect(app.byTestId('title-mode-campanha')).toBeVisible();
    await expect(app.byTestId('title-mode-plantao')).toBeVisible();
    await expect(app.byTestId('title-mode-sandbox')).toBeVisible();
    await expect(app.byTestId('title-settings-btn')).toBeVisible();
    await expect(app.byTestId('title-pro-btn')).toBeVisible();
  });

  test('T1-SPL-04: Title primary Play & Campaign CTAs enter 4-Tab Hub on Season Map', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.tapElement(app.byTestId('title-play-btn'));

    await expect(app.byTestId('season-map')).toBeVisible();
    await expect(app.byTestId('topbar')).toBeVisible();
    await expect(app.byTestId('nav-tab-missoes')).toBeVisible();

    await app.gotoTitle();
    await app.tapTitleMode('campanha');
    await expect(app.byTestId('season-map')).toBeVisible();
    await expect(app.byTestId('topbar')).toBeVisible();
    await expect(app.byTestId('nav-tab-missoes')).toBeVisible();
  });

  test('T1-SPL-05: Title secondary CTAs open Settings Modal, Pro Store, and Plantão entry', async ({
    app,
  }) => {
    await app.gotoTitle();

    await app.openSettingsFromTitle();
    await expect(app.byTestId('settings-modal')).toBeVisible();
    await app.closeSettings();

    await app.openProStoreFromTitle();
    await expect(app.byTestId('pro-store-screen')).toBeVisible();

    await app.gotoTitle();
    await app.tapTitleMode('plantao');

    const briefing = app.byTestId('briefing-screen');
    const seasonMap = app.byTestId('season-map');
    await expect(briefing.or(seasonMap)).toBeVisible({ timeout: 8_000 });
    if (await seasonMap.isVisible()) {
      await app.tapElement(app.missionNode('M1'));
      await expect(briefing).toBeVisible();
    }
    await expect(app.byTestId('mode-card-plantao')).toBeVisible();
  });
});
