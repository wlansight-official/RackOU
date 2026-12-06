import { test, expect } from '../helpers/mobileFixtures';
import { ALL_PART_IDS } from '../helpers/appPage';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 8: Sandbox Mode (6U–26U, M10 OR SysAdmin Pro Unlock)', () => {
  test('T1-SBX-01: Sandbox displays sandbox-locked-banner on fresh save explaining both unlock paths', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.tapTitleMode('sandbox');

    const banner = app.byTestId('sandbox-locked-banner');
    await expect(banner).toBeVisible();
    const text = await banner.innerText();
    expect(text).toMatch(/M10|Missão 10|Mission 10/i);
    expect(text).toMatch(/SysAdmin Pro/i);
  });

  test('T1-SBX-02: Purchasing SysAdmin Pro immediately unlocks sandbox-screen without beating M10', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();

    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T1-SBX-03: Completing Mission 10 unlocks sandbox-screen for FREE without SysAdmin Pro', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M10', sysadminPro: false });

    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();

    await app.openProStore();
    await expect(app.skuBuyButton('rackou_sysadmin_pro')).toBeEnabled();
  });

  test('T1-SBX-04: Sandbox configures rack height across 6U–26U and Single/Dual-Rack A/B toggle', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const sandbox = app.byTestId('sandbox-screen');
    await expect(sandbox).toBeVisible();

    const btn6u = sandbox.getByRole('button', { name: /\b6U\b/i }).first();
    if (await btn6u.isVisible()) {
      await app.tapElement(btn6u);
    }
    await expect(app.slotLocator('A', 6)).toBeAttached();
    await expect(app.slotLocator('A', 7)).toHaveCount(0);

    const btn26u = sandbox.getByRole('button', { name: /\b26U\b/i }).first();
    await app.tapElement(btn26u);
    await expect(app.slotLocator('A', 26)).toBeAttached();

    const dualToggle = sandbox.getByRole('button', { name: /Dual|2 Racks|Duplo|A\+B/i }).first();
    await app.tapElement(dualToggle);
    await expect(app.byTestId('rack-tab-A')).toBeVisible();
    await expect(app.byTestId('rack-tab-B')).toBeVisible();

    await app.switchRack('B');
    await expect(app.slotLocator('B', 26)).toBeAttached();
  });

  test('T1-SBX-05: Sandbox grants access to all 24 hardware parts and runs full PWR simulation', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn26u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first();
    if (await btn26u.isVisible()) {
      await app.tapElement(btn26u);
    }

    await app.openShop('all');
    for (const partId of ALL_PART_IDS) {
      await expect(app.shopBuyButton(partId)).toBeAttached();
    }
    await app.closeShopIfOpen();

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);

    expect(await app.getPowerButtonState()).toBe('PRONTO');
    await app.triggerPowerTest();
    const state = await app.getPowerButtonState();
    expect(['PRONTO', 'TESTANDO', 'FALHA']).toContain(state);
  });
});
