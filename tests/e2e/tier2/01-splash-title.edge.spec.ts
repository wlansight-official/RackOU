import { test, expect } from '../helpers/mobileFixtures';

test.describe('Tier 2 — Area 1: Splash & Title Boundaries', () => {
  test('T2-SPL-01: Rapid repeated taps on splash-skip-btn do not duplicate screens or throw errors', async ({
    app,
  }) => {
    await app.goto('/');
    const skipBtn = app.byTestId('splash-skip-btn');
    await expect(skipBtn).toBeVisible();

    await skipBtn.tap();
    await skipBtn.tap({ force: true, timeout: 500 }).catch(() => undefined);
    await skipBtn.tap({ force: true, timeout: 500 }).catch(() => undefined);

    await expect(app.byTestId('title-screen')).toHaveCount(1);
    await expect(app.byTestId('title-screen')).toBeVisible();
    await expect(app.byTestId('splash-screen')).toBeHidden();
  });

  test('T2-SPL-02: Fresh user tapping title-mode-sandbox is blocked by lock gate', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.tapTitleMode('sandbox');

    await expect(app.byTestId('sandbox-locked-banner')).toBeVisible();
    await expect(app.slotLocator('A', 1)).toHaveCount(0);
  });

  test('T2-SPL-03: Official title-logo integrity & viewport containment boundary on 390x844', async ({
    app,
  }) => {
    await app.gotoTitle();
    const logo = app.byTestId('title-logo');
    await expect(logo).toBeVisible();

    const box = await logo.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390.5);
    expect(box!.width).toBeGreaterThanOrEqual(120);
    expect(box!.height).toBeGreaterThanOrEqual(60);

    const imgCheck = await logo.evaluate((el) => {
      const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
      if (!img) return { isImg: false, ok: true };
      return { isImg: true, ok: img.complete && img.naturalWidth > 0 && img.naturalHeight > 0 };
    });
    expect(imgCheck.ok).toBe(true);
  });

  test('T2-SPL-04: Reload after partial campaign progress preserves state on Title -> Hub transition', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    const audit = await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();

    await expect(app.missionNode('M1')).toContainText(/\bS\b|5/);
    await expect(app.missionNode('M2')).toBeEnabled();
    expect((await app.readHud()).vaultValue).toBe(audit.payoutValue);
  });

  test('T2-SPL-05: Zero overlap among Title Screen CTAs and horizontal containment on 390x844', async ({
    app,
  }) => {
    await app.gotoTitle();
    const ids = [
      'title-logo',
      'title-play-btn',
      'title-mode-campanha',
      'title-mode-plantao',
      'title-mode-sandbox',
      'title-settings-btn',
      'title-pro-btn',
    ] as const;

    const boxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [];
    for (const id of ids) {
      const el = app.byTestId(id);
      await expect(el).toBeVisible();
      const box = await el.boundingBox();
      expect(box, `Missing bounding box for ${id}`).not.toBeNull();
      expect(box!.x, `${id} left edge clipped`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${id} right edge clipped past 390px`).toBeLessThanOrEqual(390.5);
      boxes.push({ id, ...box! });
    }

    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlapX = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const overlapY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
        expect(
          overlapX * overlapY,
          `Overlap detected between ${a.id} and ${b.id}`,
        ).toBeLessThanOrEqual(1);
      }
    }
  });
});
