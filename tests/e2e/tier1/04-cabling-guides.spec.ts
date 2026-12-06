import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 4: Cabling, Port Connections, GUIDE_1U & Crossings', () => {
  test('T1-CAB-01: Front Network (REDE) port-to-port 1G cabling renders SVG cables and populates CablesDrawer', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');

    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 5, {
      labelPattern: /WAN|IN/i,
    });
    await app.connectPortsBetweenUnits('A', 5, { labelPattern: /LAN|OUT/i }, 'A', 4, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });
    await app.connectPortsBetweenUnits('A', 4, { labelPattern: /^P1$|LAN|1G/i, portIndex: 0 }, 'A', 3, {
      labelPattern: /MESA|PATCH|LAN|1G/i,
    });

    const svgCableCount = await app.byTestId('rack-workspace').locator('svg path, svg line').count();
    expect(svgCableCount).toBeGreaterThanOrEqual(3);

    await app.openCables();
    const unplugCount = await app.cableUnplugButtons().count();
    expect(unplugCount).toBeGreaterThanOrEqual(3);
  });

  test('T1-CAB-02: Rear Power (ENERGIA) PSU->PDU cabling updates Watts HUD and arms PWR to PRONTO', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.assembleM1Build({ withGuide: true });
    const hud = await app.readHud();
    expect(hud.powerWatts).toBe(200);
    expect(await app.getPowerButtonState()).toBe('PRONTO');
  });

  test('T1-CAB-03: GUIDE_1U routing removes crossings, grants -1°C cooling, and awards 5/5 Golden Bolts', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.assembleM1Build({ withGuide: true, crossed: false });
    const hud = await app.readHud();
    expect(hud.tempC).toBe(34);

    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toContain('S');
  });

  test('T1-CAB-04: CablesDrawer supports single-cable unplug and LIMPAR (cables-clear-btn)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.assembleM1Build({ withGuide: true });

    expect((await app.readHud()).powerWatts).toBe(200);
    expect(await app.getPowerButtonState()).toBe('PRONTO');

    await app.switchLayer('energia');
    await app.openCables();
    const initialCount = await app.cableUnplugButtons().count();
    expect(initialCount).toBeGreaterThanOrEqual(3);

    await app.unplugFirstCableInDrawer();
    const afterUnplugCount = await app.cableUnplugButtons().count();
    expect(afterUnplugCount).toBeLessThan(initialCount);

    await app.tapElement(app.byTestId('cables-clear-btn'));
    expect(await app.cableUnplugButtons().count()).toBe(0);
    await app.closeCablesIfOpen();

    expect((await app.readHud()).powerWatts).toBe(0);
    expect(await app.getPowerButtonState()).toBe('OFF');
  });

  test('T1-CAB-05: High-speed (100G Inter-Rack / IB400G) & Liquid Cooling (CDU_LIQ_3U -> GPU_NODE_4U) cabling', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M9' });
    await app.startMission('M10', 'zen');

    await app.installPartAtEmptySlot('A', 25, 'SWITCH_IB400');
    await app.installPartAtEmptySlot('B', 25, 'SWITCH_IB400');
    await app.installPartAtEmptySlot('B', 1, 'CDU_LIQ_3U');
    await app.installPartAtEmptySlot('B', 4, 'GPU_NODE_4U');

    // Inter-Rack 400G InfiniBand fiber link A <-> B
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 25, { labelPattern: /IB|400G|INTER/i, portIndex: 0 }, 'B', 25, {
      labelPattern: /IB|400G|INTER/i,
      portIndex: 0,
    });
    await app.connectPortsBetweenUnits('B', 4, { labelPattern: /IB|400G|NIC/i, portIndex: 0 }, 'B', 25, {
      labelPattern: /IB|400G/i,
      portIndex: 1,
    });

    const tempBeforeLiquid = (await app.readHud()).tempC;
    await app.wireLiquidHose('B', 1, 4, 0);
    const tempAfterLiquid = (await app.readHud()).tempC;

    expect(tempAfterLiquid).toBeLessThan(tempBeforeLiquid);
    expect(tempAfterLiquid).toBeGreaterThanOrEqual(18);

    await app.openCables();
    expect(await app.cableUnplugButtons().count()).toBeGreaterThanOrEqual(3);
  });
});
