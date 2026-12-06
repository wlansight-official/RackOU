import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 5: Unit Inspector (FRENTE/TRÁS), Lock, Unscrew, Eject & Reboot', () => {
  test('T1-INS-01: Tapping installed unit opens Unit Inspector with FRENTE/TRÁS details & passive-unit label', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');

    await app.inspectUnitAt('A', 4);
    const switchInspector = await app.byTestId('unit-inspector').innerText();
    expect(switchInspector).toMatch(/FRENTE|FRONT/i);
    expect(switchInspector).toMatch(/TRÁS|BACK|REAR/i);
    expect(switchInspector).toMatch(/100\s*W/i);
    expect(switchInspector).toMatch(/\+?4\s*°C/);
    await expect(app.byTestId('inspector-unscrew-btn')).toBeVisible();
    await expect(app.byTestId('inspector-eject-btn')).toBeVisible();

    await app.closeInspectorIfOpen();
    await app.inspectUnitAt('A', 3);
    const patchInspector = await app.byTestId('unit-inspector').innerText();
    expect(patchInspector).toMatch(/0\s*W|SEM ENERGIA|PASSIV/i);
  });

  test('T1-INS-02: Unscrew + Eject sequence removes uncabled unit and refunds purchase price', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    expect((await app.readHud()).budgetValue).toBe(1300);
    expect((await app.readHud()).tempC).toBe(29);

    await app.inspectUnitAt('A', 4);
    await app.unscrewSelectedUnit();
    await app.ejectSelectedUnit();

    await expect(app.slotLocator('A', 4)).not.toContainText(/SWITCH/i);
    expect((await app.readHud()).budgetValue).toBe(1800);
    expect((await app.readHud()).tempC).toBe(25);
  });

  test('T1-INS-03: Unplugging all attached cables unlocks inspector-eject-btn after unscrewing', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);

    await app.inspectUnitAt('A', 6);
    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();
    await app.closeInspectorIfOpen();

    await app.clearCables();
    await app.closeCablesIfOpen();

    await app.inspectUnitAt('A', 6);
    await app.unscrewSelectedUnit();
    await expect(app.byTestId('inspector-eject-btn')).toBeEnabled();
    await app.ejectSelectedUnit();

    await expect(app.slotLocator('A', 6)).not.toContainText(/MODEM/i);
    expect((await app.readHud()).budgetValue).toBe(1550); // 1800 - 250 (PDU_1500 remains)
  });

  test('T1-INS-04: Frozen Asset REBOOT ATIVO clears hung state on Rescue Mission (M4)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M3' });
    await app.startMission('M4', 'padrao');

    const frozenU = await app.findFrozenSlotInRack('A', 18);
    await app.inspectUnitAt('A', frozenU);

    const rebootBtn = app.byTestId('inspector-reboot-btn');
    await expect(rebootBtn).toBeVisible();
    await expect(rebootBtn).toBeEnabled();
    await app.rebootSelectedUnit();

    await expect(rebootBtn).toBeHidden({ timeout: 5_000 }).catch(async () => {
      await expect(rebootBtn).toBeDisabled({ timeout: 5_000 });
    });

    await app.closeInspectorIfOpen();
    const slotText = await app.slotLocator('A', frozenU).innerText();
    expect(slotText).not.toMatch(/TRAVADO|FROZEN/i);
  });

  test('T1-INS-05: Selecting another unit updates Inspector cleanly without stale screw/lock status', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');

    await app.inspectUnitAt('A', 6);
    await app.unscrewSelectedUnit();
    await expect(app.byTestId('inspector-eject-btn')).toBeEnabled();

    await app.closeInspectorIfOpen();
    await app.inspectUnitAt('A', 5);
    await expect(app.byTestId('unit-inspector')).toContainText(/ROUTER|ROTEADOR/i);
    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();

    await app.closeInspectorIfOpen();
    await app.inspectUnitAt('A', 6);
    await expect(app.byTestId('inspector-eject-btn')).toBeEnabled();
  });
});
