import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 3: Rack 3-Layer Workspace, Dual-Rack A/B, Shop & Auto-Install Ux', () => {
  test('T1-RCK-01: 3-Layer Switcher (REDE | ENERGIA | AR Q/F) updates rack overlay in-place', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');

    await app.switchLayer('rede');
    await expect(app.byTestId('rack-workspace')).toBeVisible();
    await expect(app.slotLocator('A', 6)).toContainText(/MODEM|WAN|LAN/i);

    await app.switchLayer('energia');
    await expect(app.byTestId('rack-workspace')).toBeVisible();
    await expect(app.slotLocator('A', 1)).toContainText(/PDU|T1|1500|1[.,]500/i);

    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toBeVisible();
    await expect(app.byTestId('rack-workspace')).toContainText(/ENTRADA|SAÍDA|IN|OUT|ΔT|°C/i);
  });

  test('T1-RCK-02: Tap-Empty-Slot (Ux) -> Shop Auto-Install mounts unit at exact chosen slot & updates HUD', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    const hudBefore = await app.readHud();
    expect(hudBefore.budgetValue).toBe(1800);
    expect(hudBefore.tempC).toBe(25);

    await app.tapSlot('A', 6);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    await expect(app.byTestId('shop-drawer')).toContainText(/U6/i);

    await app.buyPartInShop('MODEM_ISP');
    await app.closeShopIfOpen();

    await expect(app.slotLocator('A', 6)).toContainText(/MODEM/i);
    await expect(app.slotLocator('A', 1)).not.toContainText(/MODEM/i);

    const hudAfter = await app.readHud();
    expect(hudAfter.budgetValue).toBe(1600);
    expect(hudAfter.tempC).toBe(27);
  });

  test('T1-RCK-03: Shop Drawer category filters (TODOS | REDE | ENERGIA | EXTRAS) filter cards accurately', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.openShop();

    await app.selectShopFilter('rede');
    await expect(app.shopBuyButton('MODEM_ISP')).toBeVisible();
    await expect(app.shopBuyButton('PDU_1500')).toBeHidden();
    await expect(app.shopBuyButton('GUIDE_1U')).toBeHidden();

    await app.selectShopFilter('energia');
    await expect(app.shopBuyButton('PDU_1500')).toBeVisible();
    await expect(app.shopBuyButton('MODEM_ISP')).toBeHidden();

    await app.selectShopFilter('extras');
    await expect(app.shopBuyButton('GUIDE_1U')).toBeVisible();
    await expect(app.shopBuyButton('BLANKING_1U')).toBeVisible();
    await expect(app.shopBuyButton('MODEM_ISP')).toBeHidden();

    await app.selectShopFilter('all');
    await expect(app.shopBuyButton('MODEM_ISP')).toBeVisible();
    await expect(app.shopBuyButton('PDU_1500')).toBeVisible();
    await expect(app.shopBuyButton('GUIDE_1U')).toBeVisible();
  });

  test('T1-RCK-04: Multi-U (2U) placement & M2 FAN_TRAY_1U (5A fix) cooling math', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1' });
    await app.startMission('M2', 'zen');

    const hudStart = await app.readHud();
    expect(hudStart.budgetValue).toBe(4000);
    expect(hudStart.tempC).toBe(28);

    await app.installPartAtEmptySlot('A', 4, 'NAS_2U');
    const hudAfterNas = await app.readHud();
    expect(hudAfterNas.budgetValue).toBe(2600);
    expect(hudAfterNas.tempC).toBe(38);

    // Verify 5A fix: FAN_TRAY_1U is unlocked and buyable in M2 (Era 1)
    await app.installPartAtEmptySlot('A', 12, 'FAN_TRAY_1U');
    const hudAfterFan = await app.readHud();
    expect(hudAfterFan.budgetValue).toBe(2150);
    expect(hudAfterFan.tempC).toBe(24);
  });

  test('T1-RCK-05: Dual-Rack RACK A | RACK B switching preserves independent rack grids', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M6' });
    await app.startMission('M7', 'zen');

    await expect(app.byTestId('rack-tab-A')).toBeVisible();
    await expect(app.byTestId('rack-tab-B')).toBeVisible();

    await app.installPartAtEmptySlot('A', 18, 'SWITCH_100G');
    await app.installPartAtEmptySlot('B', 10, 'SRV_CLOUD_2U');

    await app.switchRack('A');
    await expect(app.slotLocator('A', 18)).toContainText(/100G|SWITCH/i);
    await expect(app.slotLocator('A', 10)).not.toContainText(/CLOUD/i);

    await app.switchRack('B');
    await expect(app.slotLocator('B', 10)).toContainText(/CLOUD/i);
    await expect(app.slotLocator('B', 18)).not.toContainText(/100G/i);
  });

  test('T1-RCK-06: Buying multiple units of the same part stacks across distinct slots', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1' });
    await app.startMission('M2', 'zen');

    await app.installPartAtEmptySlot('A', 1, 'BLANKING_1U');
    await app.installPartAtEmptySlot('A', 2, 'BLANKING_1U');

    await expect(app.slotLocator('A', 1)).toContainText(/BLANK|TAMPA|CEGA/i);
    await expect(app.slotLocator('A', 2)).toContainText(/BLANK|TAMPA|CEGA/i);

    const hud = await app.readHud();
    expect(hud.budgetValue).toBe(3880);
    expect(hud.tempC).toBe(22);
  });
});
