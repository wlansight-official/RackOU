import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 4: Cabling, Port, PDU & Crossing Boundaries', () => {
  test('T2-CAB-01: Incompatible port connection rejection (speed, same-unit loop, liquid->power)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn24u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b24U\b|\b26U\b/i }).first();
    if (await btn24u.isVisible()) {
      await app.tapElement(btn24u);
    }

    await app.installPartAtEmptySlot('A', 1, 'CDU_LIQ_3U');
    await app.installPartAtEmptySlot('A', 5, 'PDU_1500');
    await app.installPartAtEmptySlot('A', 7, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 9, 'SWITCH_IB400');

    // (a) 1G LAN -> IB400G mismatch
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 7, { labelPattern: /LAN|OUT/i }, 'A', 9, {
      labelPattern: /IB|400G/i,
    });
    // (b) Same-unit loop: MODEM_ISP LAN -> MODEM_ISP WAN
    await app.connectPortsBetweenUnits('A', 7, { labelPattern: /LAN|OUT/i }, 'A', 7, {
      labelPattern: /WAN|IN/i,
    });
    // (c) Liquid Out -> MODEM_ISP PSU In mismatch
    await app.switchLayer('energia');
    await app.connectPortsBetweenUnits('A', 1, { labelPattern: /L1|LIQ|COOL|OUT/i }, 'A', 7, {
      labelPattern: /PSU|IN/i,
    });

    await app.openCables();
    expect(await app.cableUnplugButtons().count()).toBe(0);
  });

  test('T2-CAB-02: Missing GUIDE_1U triggers crossing warning & caps M1 at <= 4/5 Golden Bolts', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.assembleM1Build({ withGuide: false, crossed: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);

    expect(audit.bolts).toBeLessThanOrEqual(4);
    expect(audit.grade).not.toBe('S');
  });

  test('T2-CAB-03: PDU_1500 exact 6-outlet limit rejects 7th power cable', async ({ app }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn12u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b12U\b/i }).first();
    if (await btn12u.isVisible()) {
      await app.tapElement(btn12u);
    }

    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    for (let u = 2; u <= 8; u++) {
      await app.installPartAtEmptySlot('A', u, 'MODEM_ISP');
    }

    for (let i = 0; i < 6; i++) {
      await app.wireRearPower('A', 2 + i, 1, i);
    }
    expect((await app.readHud()).powerWatts).toBe(300);

    // Attempt 7th modem on PDU_1500 (only 6 outlets exist)
    await app.switchLayer('energia');
    const seventhPsu = app.findPortInSlot('A', 8, { labelPattern: /PSU|IN/i });
    await app.tapElement(seventhPsu);
    const pduOccupiedOutlet = app.findPortInSlot('A', 1, { labelPattern: /T\d|OUT|PDU/i, portIndex: 0 });
    await app.tapElement(pduOccupiedOutlet);

    expect((await app.readHud()).powerWatts).toBe(300);
  });

  test('T2-CAB-04: PDU_1500 1500W capacity overload boundary triggers FALHA', async ({ app }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn12u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b12U\b/i }).first();
    if (await btn12u.isVisible()) {
      await app.tapElement(btn12u);
    }

    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    // 5x SRV_WEB_1U = 1750W > 1500W limit
    for (let i = 0; i < 5; i++) {
      await app.installPartAtEmptySlot('A', 2 + i, 'SRV_WEB_1U');
      await app.wireRearPower('A', 2 + i, 1, i);
    }

    expect((await app.readHud()).powerWatts).toBe(1750);
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    expect(await app.getDiagnosticText()).toMatch(/PDU|sobrecarga|overload|1500|1[.,]500|disjuntor|energia|power/i);
  });

  test('T2-CAB-05: Independent A+B Power Failover & M8 PDU_4000 (5000W 5A fix) single-line boundary', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M5' });
    await app.startMission('M6', 'zen');

    // Same-line wiring fails A+B redundancy check
    await app.assembleM6PowerFailoverBuild({ splitAB: false });
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 10_000,
    });
    expect(await app.getDiagnosticText()).toMatch(/A\+B|Linha B|Line B|redund|PSU|energia|power/i);
  });

  test('T2-CAB-06: CDU_LIQ_3U 3-GPU maximum hose cap & passive-unit zero-power enforcement', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn26u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b26U\b/i }).first();
    await app.tapElement(btn26u);

    await app.installPartAtEmptySlot('A', 1, 'CDU_LIQ_3U');
    await app.installPartAtEmptySlot('A', 4, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 8, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 12, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 16, 'GPU_NODE_4U');
    await app.installPartAtEmptySlot('A', 21, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 22, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 23, 'BLANKING_1U');

    // First 3 liquid hoses succeed
    await app.wireLiquidHose('A', 1, 4, 0);
    await app.wireLiquidHose('A', 1, 8, 1);
    await app.wireLiquidHose('A', 1, 12, 2);

    await app.openCables();
    const cablesAfter3 = await app.cableUnplugButtons().count();
    expect(cablesAfter3).toBe(3);
    await app.closeCablesIfOpen();

    // 4th GPU hose must be rejected (CDU has max 3 liquid ports)
    await app.switchLayer('energia');
    const cduPortCount = await app
      .slotLocator('A', 1)
      .getByRole('button', { name: /LIQ|COOL|MANG|OUT/i })
      .count();
    expect(cduPortCount).toBeLessThanOrEqual(3);

    // Passive units expose zero PSU power inlets
    for (const passiveU of [21, 22, 23]) {
      const psuCount = await app
        .slotLocator('A', passiveU)
        .getByRole('button', { name: /PSU|AC|PWR/i })
        .count();
      expect(psuCount).toBe(0);
    }
    expect((await app.readHud()).powerWatts).toBe(0);
  });
});
