import { test, expect } from '../helpers/mobileFixtures';
import { parseTimerSeconds } from '../helpers/appPage';

test.describe('Tier 2 — Area 2: Hub, Season Map & Briefing Boundaries', () => {
  test('T2-HUB-01: Locked missions (M2, M5, M10) on fresh save cannot be opened into Briefing', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();

    for (const id of ['M2', 'M5', 'M10'] as const) {
      const node = app.missionNode(id);
      await node.scrollIntoViewIfNeeded();
      const disabled = await node.isDisabled();
      if (!disabled) {
        await node.tap({ force: true });
      }
      await expect(app.byTestId('briefing-screen')).toBeHidden();
    }
  });

  test('T2-HUB-02: Switching Hub tabs mid-mission preserves installed hardware, cables, and remaining budget', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);

    expect((await app.readHud()).budgetValue).toBe(1350);
    expect((await app.readHud()).powerWatts).toBe(50);

    await app.switchHubTab('cofre');
    await app.switchHubTab('museu');
    await app.switchHubTab('rack');
    await expect(app.byTestId('rack-workspace')).toBeVisible();

    await expect(app.slotLocator('A', 6)).toContainText(/MODEM/i);
    await expect(app.slotLocator('A', 1)).toContainText(/PDU/i);
    expect((await app.readHud()).budgetValue).toBe(1350);
    expect((await app.readHud()).powerWatts).toBe(50);
  });

  test('T2-HUB-03: Tapping nav-tab-rack directly before choosing any mission degrades safely', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.tapElement(app.byTestId('nav-tab-rack'));

    await expect(
      app.byTestId('rack-workspace').or(app.byTestId('season-map')).or(app.byTestId('briefing-screen')),
    ).toBeVisible({ timeout: 5_000 });
  });

  test('T2-HUB-04: Exiting/restarting a Plantão mission cleans up countdown timers (no double-tick leak)', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'plantao');
    await expect(app.byTestId('hud-timer')).toBeVisible();
    await page.waitForTimeout(1_100);

    // Abort to Season Map and restart Plantão
    await app.switchHubTab('missoes');
    await app.startMission('M1', 'plantao');

    const t0 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    await page.waitForTimeout(2_100);
    const t1 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());

    const delta = t0 - t1;
    expect(delta).toBeGreaterThanOrEqual(1);
    expect(delta).toBeLessThanOrEqual(3);
  });

  test('T2-HUB-05: Anti-Double-Payout Guard on Mission Replay (PROJECT.md Feature #10)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    const firstAudit = await app.completeM1ViaUI('zen');
    expect(firstAudit.bolts).toBe(5);
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    const vaultAfterFirst = (await app.readHud()).vaultValue;
    expect(vaultAfterFirst).toBe(firstAudit.payoutValue);

    // Replay M1 identically in Zen mode
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    const vaultAfterReplay = (await app.readHud()).vaultValue;
    expect(vaultAfterReplay).toBe(vaultAfterFirst);
  });
});
