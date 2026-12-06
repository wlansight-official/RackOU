import { test, expect } from '../helpers/mobileFixtures';

test.describe('Tier 2 — Area 8: Sandbox Boundaries', () => {
  test('T2-SBX-01: Sandbox rack height enforces [6U..26U] inclusive bounds', async ({ app }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const sandbox = app.byTestId('sandbox-screen');
    const btn6u = sandbox.getByRole('button', { name: /\b6U\b/i }).first();
    if (await btn6u.isVisible()) {
      await app.tapElement(btn6u);
    }
    await expect(app.slotLocator('A', 1)).toBeAttached();
    await expect(app.slotLocator('A', 6)).toBeAttached();
    await expect(app.slotLocator('A', 7)).toHaveCount(0);

    const btn26u = sandbox.getByRole('button', { name: /\b26U\b/i }).first();
    await app.tapElement(btn26u);
    await expect(app.slotLocator('A', 26)).toBeAttached();
    await expect(app.slotLocator('A', 27)).toHaveCount(0);
  });

  test('T2-SBX-02: Shrinking Sandbox rack height (26U -> 6U) clears out-of-range units safely with 0 phantom watts', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const sandbox = app.byTestId('sandbox-screen');
    await app.tapElement(sandbox.getByRole('button', { name: /\b26U\b/i }).first());

    await app.installPartAtEmptySlot('A', 20, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 20, 1, 0);
    expect((await app.readHud()).powerWatts).toBe(100);

    await app.tapElement(sandbox.getByRole('button', { name: /\b6U\b/i }).first());
    await expect(app.slotLocator('A', 20)).toHaveCount(0);
    expect((await app.readHud()).powerWatts).toBe(0);
  });

  test('T2-SBX-03: Reset Campaign preserves Sandbox access unlocked via SysAdmin Pro', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();

    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();

    await app.openSettings();
    await app.resetCampaign();
    await app.closeSettings();

    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T2-SBX-04: Sandbox activity never alters Campaign Vault balance or unlocks Campaign Missions', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn6u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b6U\b/i }).first();
    if (await btn6u.isVisible()) {
      await app.tapElement(btn6u);
    }

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();

    await app.gotoTitle();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(0);

    const m2 = app.missionNode('M2');
    const disabled = await m2.isDisabled();
    if (!disabled) {
      await m2.tap({ force: true });
    }
    await expect(app.byTestId('briefing-screen')).toBeHidden();
  });

  test('T2-SBX-05: Extreme Sandbox GPU load (3x GPU_NODE_4U without liquid cooling) produces deterministic FALHA without NaN', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    await app.tapElement(app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first());

    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.installPartAtEmptySlot('A', 4, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 8, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 12, 'GPU_NODE_4U');
    await app.wireRearPower('A', 4, 1, 0);
    await app.wireRearPower('A', 8, 1, 1);
    await app.wireRearPower('A', 12, 1, 2);

    const hud = await app.readHud();
    expect(Number.isFinite(hud.powerWatts)).toBe(true);
    expect(Number.isFinite(hud.tempC)).toBe(true);
    expect(hud.powerText).not.toMatch(/NaN|Infinity/i);
    expect(hud.tempText).not.toMatch(/NaN|Infinity/i);
    expect(hud.tempC).toBeGreaterThan(75);

    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
  });
});
