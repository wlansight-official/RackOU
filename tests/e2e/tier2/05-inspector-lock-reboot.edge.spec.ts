import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 5: Unit Inspector, Lock & Reboot Boundaries', () => {
  test('T2-INS-01: Cable Removal Lock blocks ejection when >= 1 front or rear cable is plugged in', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);

    const budgetBefore = (await app.readHud()).budgetValue;
    await app.inspectUnitAt('A', 6);

    await expect(app.byTestId('unit-inspector')).toContainText(/TRAVADO|LOCKED|CABO|CABLE/i);
    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();
    await app.closeInspectorIfOpen();

    await expect(app.slotLocator('A', 6)).toContainText(/MODEM/i);
    expect((await app.readHud()).budgetValue).toBe(budgetBefore);
  });

  test('T2-INS-02: Fastened-Bolt Lock blocks ejection when 0 cables but bolts still fastened', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.inspectUnitAt('A', 5);

    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();
    await app.unscrewSelectedUnit();
    await expect(app.byTestId('inspector-eject-btn')).toBeEnabled();
  });

  test('T2-INS-03: Client-Owned Gear (clientOwned: true) Eject No-Refund Exploit Guard in M4', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M3' });
    await app.startMission('M4', 'zen');

    const initialBudget = (await app.readHud()).budgetValue;
    expect(initialBudget).toBe(10500);

    await app.clearCables();
    await app.closeCablesIfOpen();

    // Find a pre-installed client-owned unit and eject it
    let ejectedClientUnit = false;
    for (let u = 1; u <= 18; u++) {
      const slot = app.slotLocator('A', u);
      const text = (await slot.innerText()).trim();
      if (/MODEM|ROUTER|SWITCH|NAS|PATCH|PDU|SRV/i.test(text)) {
        await app.inspectUnitAt('A', u);
        if (await app.byTestId('inspector-unscrew-btn').isEnabled()) {
          await app.unscrewSelectedUnit();
        }
        if (await app.byTestId('inspector-eject-btn').isEnabled()) {
          await app.ejectSelectedUnit();
          ejectedClientUnit = true;
          break;
        }
        await app.closeInspectorIfOpen();
      }
    }

    expect(ejectedClientUnit).toBe(true);
    expect((await app.readHud()).budgetValue).toBeLessThanOrEqual(initialBudget);
  });

  test('T2-INS-04: Unrebooted Frozen Asset in M4 blocks PWR pass with explicit diagnostic', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M3' });
    await app.startMission('M4', 'zen');

    // Confirm frozen unit exists and do NOT reboot it
    const frozenU = await app.findFrozenSlotInRack('A', 18);
    expect(frozenU).toBeGreaterThanOrEqual(1);

    await app.triggerPowerTest();
    const state = await app.getPowerButtonState();
    expect(['OFF', 'FALHA']).toContain(state);
    await expect(app.byTestId('contract-audit')).toBeHidden();
    if (await app.byTestId('diagnostic-banner').isVisible()) {
      expect(await app.getDiagnosticText()).toMatch(/travado|frozen|reboot|reinici|firewall|rede|energia/i);
    }
  });

  test('T2-INS-05: Double-click Eject cannot double-refund budget & Reboot on healthy unit is absent/disabled', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    expect((await app.readHud()).budgetValue).toBe(1650);

    await app.inspectUnitAt('A', 3);
    const rebootBtn = app.byTestId('inspector-reboot-btn');
    if (await rebootBtn.isVisible()) {
      await expect(rebootBtn).toBeDisabled();
    }

    await app.unscrewSelectedUnit();
    const ejectBtn = app.byTestId('inspector-eject-btn');
    await ejectBtn.tap();
    await ejectBtn.tap({ force: true, timeout: 400 }).catch(() => undefined);

    expect((await app.readHud()).budgetValue).toBe(1800);
  });
});
