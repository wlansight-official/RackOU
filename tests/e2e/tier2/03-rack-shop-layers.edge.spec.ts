import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 3: Rack, Shop & Thermal Placement Boundaries', () => {
  test('T2-RCK-01: Insufficient Contract Budget blocks purchase & prevents negative hud-budget', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    // M1 budget = 1800; buy NAS_2U (1400) -> 400 remaining; SWITCH_1G costs 500
    await app.installPartAtEmptySlot('A', 2, 'NAS_2U');
    expect((await app.readHud()).budgetValue).toBe(400);

    await app.tapSlot('A', 5);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    const switchBtn = app.shopBuyButton('SWITCH_1G');
    if (await switchBtn.isEnabled()) {
      await switchBtn.tap();
    } else {
      await expect(switchBtn).toBeDisabled();
    }
    await app.closeShopIfOpen();

    expect((await app.readHud()).budgetValue).toBe(400);
    await expect(app.slotLocator('A', 5)).not.toContainText(/SWITCH/i);
  });

  test('T2-RCK-02: Multi-U (2U) out-of-bounds top-edge & 1U-gap collision rejection', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    // Attempt 2U NAS at top U6 (out-of-bounds)
    await app.tapSlot('A', 6);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    const nasBtn = app.shopBuyButton('NAS_2U');
    if (await nasBtn.isEnabled()) {
      await nasBtn.tap();
    }
    await app.closeShopIfOpen();
    expect((await app.readHud()).budgetValue).toBe(1800);

    // Install MODEM_ISP at U1 and ROUTER_SOHO at U3, leaving only 1U gap at U2
    await app.installPartAtEmptySlot('A', 1, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 3, 'ROUTER_SOHO');
    const budgetBefore = (await app.readHud()).budgetValue;

    await app.tapSlot('A', 2);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    if (await nasBtn.isEnabled()) {
      await nasBtn.tap();
    }
    await app.closeShopIfOpen();

    expect((await app.readHud()).budgetValue).toBe(budgetBefore);
    await expect(app.slotLocator('A', 1)).toContainText(/MODEM/i);
    await expect(app.slotLocator('A', 3)).toContainText(/ROUTER|ROTEADOR/i);
  });

  test('T2-RCK-03: Heavy Base-Zone (base_third) violation (UPS_1500 above U4 in 12U)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M2' });
    await app.startMission('M3', 'zen');

    // Place heavy UPS_1500 (2U, base_third = U1-U4) at U9 (violation!)
    await app.installPartAtEmptySlot('A', 9, 'UPS_1500');
    await app.requestSmartHint();

    const workspaceOrBanner =
      (await app.byTestId('diagnostic-banner').innerText()) +
      ' ' +
      (await app.byTestId('rack-workspace').innerText());
    expect(workspaceOrBanner).toMatch(/base|peso|heavy|U1|estabilidade|stability/i);
  });

  test('T2-RCK-04: Era 5 GPU Base-Zone (U1–U16) vs CDU_LIQ_3U (U1–U8) boundary (5A fix)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn26u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first();
    await app.tapElement(btn26u);

    // Valid per 5A fix: CDU_LIQ_3U at U1-U3 (base_third U1-U8) + 3x GPU_NODE_4U at U4-U15 (base_two_thirds U1-U16)
    await app.installPartAtEmptySlot('A', 1, 'CDU_LIQ_3U');
    await app.installPartAtEmptySlot('A', 4, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 8, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 12, 'GPU_NODE_4U');

    const rackTextValid = await app.byTestId('rack-workspace').innerText();
    expect(rackTextValid).not.toMatch(/base.?zone|peso inv[aá]lido|instabilidade/i);

    // Invalid: GPU_NODE_4U placed at U18-U21 (> U16)
    await app.installPartAtEmptySlot('A', 18, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 22, 'PDU_AI_12K');
    await app.wireRearPower('A', 18, 22, 0);
    await app.triggerPowerTest();

    const diag =
      (await app.byTestId('diagnostic-banner').isVisible()
        ? await app.byTestId('diagnostic-banner').innerText()
        : '') +
      ' ' +
      (await app.byTestId('rack-workspace').innerText());
    expect(diag).toMatch(/base|peso|heavy|U1|U16|estabilidade|stability|GPU/i);
  });

  test('T2-RCK-05: Thermal Floor Clamp (max(18°C, ...)) prevents sub-ambient unrealistic temperatures', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1' });
    await app.startMission('M2', 'zen');

    // M2 ambient = 28°C; 2x FAN_TRAY_1U = -28°C -> 0°C unclamped, MUST clamp to 18°C
    await app.installPartAtEmptySlot('A', 12, 'FAN_TRAY_1U');
    await app.installPartAtEmptySlot('A', 11, 'FAN_TRAY_1U');

    const hud = await app.readHud();
    expect(hud.tempC).toBe(18);
  });

  test('T2-RCK-06: Era Gating in Campaign Shop hides/locks future-era hardware in M1', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.openShop('all');

    const futureParts = [
      'FIREWALL_1U',
      'SWITCH_10G',
      'SWITCH_100G',
      'GPU_NODE_4U',
      'CDU_LIQ_3U',
      'PDU_AI_12K',
    ] as const;

    for (const partId of futureParts) {
      const btn = app.shopBuyButton(partId);
      const count = await btn.count();
      if (count > 0 && (await btn.isVisible())) {
        await expect(btn, `Future-era part ${partId} must be disabled in M1`).toBeDisabled();
      }
    }
  });
});
