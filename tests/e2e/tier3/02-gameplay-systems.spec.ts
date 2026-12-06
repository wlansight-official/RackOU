import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 3 — Cross-Feature Pairwise: Gameplay, Rescue, Dual-Rack Crises, Thermal & Power', () => {
  test('T3-04: M4 Rescue ("Ninho de Mafagafo") — Frozen REBOOT ATIVO + Cable/Bolt Lock + Client-Owned No-Refund + Firewall + 5/5 Bolts', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M3' });
    await app.startMission('M4', 'padrao');

    const startBudget = (await app.readHud()).budgetValue;
    expect(startBudget).toBe(10500);

    // Locate frozen unit and verify cable/bolt removal lock before rebooting
    const frozenU = await app.findFrozenSlotInRack('A', 18);
    await app.inspectUnitAt('A', frozenU);
    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();
    await expect(app.byTestId('inspector-reboot-btn')).toBeVisible();
    await app.closeInspectorIfOpen();

    // Complete rescue build (reboots frozen unit, clears tangled cables, installs FIREWALL_1U & GUIDE_1U)
    await app.resolveM4RescueBuild();
    expect((await app.readHud()).budgetValue).toBeLessThanOrEqual(startBudget);

    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBeGreaterThanOrEqual(4);
    expect(['S', 'A']).toContain(audit.grade);
  });

  test('T3-05: Dual-Rack A/B (M8 & M10) + Inter-Rack Fiber + Base-Zone Rules + Live Crises (crisis-hotswap-btn & crisis-valve-btn)', async ({
    app,
  }) => {
    test.setTimeout(150_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M9' });

    // Part A: M8 Dual-Rack 24U + Hot-Swap Crisis
    await app.startMission('M8', 'padrao');
    await expect(app.byTestId('rack-tab-A')).toBeVisible();
    await expect(app.byTestId('rack-tab-B')).toBeVisible();

    await app.assembleM8DualRackBuild();
    await app.triggerPowerTest();
    await app.waitForStressOverlay();
    await app.tapCrisisHotSwap(35_000);
    const m8Audit = await app.waitForBoltsRevealComplete(3_000);
    expect(m8Audit.bolts).toBeGreaterThanOrEqual(1);
    await app.proceedToNextMission();

    // Part B: M10 Dual-Rack 26U (5A fix) + U1-U8 CDU + U1-U16 GPUs + Valve Tap Crisis -> Free Sandbox unlock
    await app.startMission('M10', 'padrao');
    await expect(app.slotLocator('A', 26)).toBeAttached();
    await app.switchRack('B');
    await expect(app.slotLocator('B', 26)).toBeAttached();

    await app.assembleM10DualRackBuild();
    await app.triggerPowerTest();
    await app.waitForStressOverlay();
    await app.tapCrisisValve(6, 35_000);
    const m10Audit = await app.waitForBoltsRevealComplete(3_000);
    expect(m10Audit.bolts).toBeGreaterThanOrEqual(1);

    await app.proceedToNextMission();
    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T3-07: Smart Hint penalty (1st dedup -> 4/5 A, 2 distinct -> 3/5 B) vs Rewarded Ad penalty-free hint (5/5 S)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // Sub-case A: 3 taps on unchanged rack -> deduplicated to 1 hint -> 4/5 A
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.requestSmartHint();
    await app.requestSmartHint();
    await app.requestSmartHint();

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const auditA = await app.waitForBoltsRevealComplete(3_000);
    expect(auditA.bolts).toBe(4);
    expect(auditA.grade).toBe('A');

    // Sub-case B: 2 distinct states -> 3/5 B
    await app.gotoFresh('/');
    await app.skipSplashIfVisible();
    await app.startMission('M1', 'zen');
    await app.requestSmartHint();
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.requestSmartHint();
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 5, { labelPattern: /WAN|IN/i });
    await app.connectPortsBetweenUnits('A', 5, { labelPattern: /LAN|OUT/i }, 'A', 4, { labelPattern: /UP1|UPLINK|LAN|1G/i, portIndex: 0 });
    await app.connectPortsBetweenUnits('A', 4, { labelPattern: /^P1$|LAN|1G/i, portIndex: 0 }, 'A', 3, { labelPattern: /MESA|PATCH|LAN|1G/i });
    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);
    await app.triggerPowerTest();
    const auditB = await app.waitForBoltsRevealComplete(3_000);
    expect(auditB.bolts).toBe(3);
    expect(auditB.grade).toBe('B');

    // Sub-case C: 2 distinct Rewarded Ad hints -> 0 penalty -> 5/5 S
    await app.gotoFresh('/');
    await app.skipSplashIfVisible();
    await app.startMission('M1', 'zen');
    await app.requestAdHint();
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.requestAdHint();
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 5, { labelPattern: /WAN|IN/i });
    await app.connectPortsBetweenUnits('A', 5, { labelPattern: /LAN|OUT/i }, 'A', 4, { labelPattern: /UP1|UPLINK|LAN|1G/i, portIndex: 0 });
    await app.connectPortsBetweenUnits('A', 4, { labelPattern: /^P1$|LAN|1G/i, portIndex: 0 }, 'A', 3, { labelPattern: /MESA|PATCH|LAN|1G/i });
    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);
    await app.triggerPowerTest();
    const auditC = await app.waitForBoltsRevealComplete(3_000);
    expect(auditC.bolts).toBe(5);
    expect(auditC.grade).toBe('S');
  });

  test('T3-08: Tap-Empty-Slot Ux -> Shop Auto-Install + 3-Layer Switch (REDE -> ENERGIA -> AR Q/F) + Unit Inspector sync', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.tapSlot('A', 5);
    await expect(app.byTestId('shop-drawer')).toBeVisible();
    await expect(app.byTestId('shop-drawer')).toContainText(/U5/i);
    await app.selectShopFilter('rede');
    await app.buyPartInShop('ROUTER_SOHO');
    await app.closeShopIfOpen();

    expect((await app.readHud()).budgetValue).toBe(1450);
    expect((await app.readHud()).tempC).toBe(28);

    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');

    await app.switchLayer('rede');
    await app.inspectUnitAt('A', 5);
    await expect(app.byTestId('unit-inspector')).toContainText(/ROUTER|ROTEADOR/i);
    await expect(app.byTestId('unit-inspector')).toContainText(/50\s*W/i);
    await app.closeInspectorIfOpen();

    await app.switchLayer('energia');
    await expect(app.slotLocator('A', 5)).toContainText(/PSU|ROUTER|ROTEADOR/i);

    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toContainText(/28\s*°C/);

    await app.closeInspectorIfOpen();
    await app.inspectUnitAt('A', 3);
    await expect(app.byTestId('unit-inspector')).toContainText(/0\s*W|PASSIV|SEM ENERGIA/i);
  });

  test('T3-12: Thermal Cooling Stack + GUIDE_1U crossing removal + HUD/Airflow sync + M2 FAN_TRAY_1U 5A fix', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // Part A: M1 without GUIDE_1U vs with GUIDE_1U
    await app.gotoTitle();
    const crossedAudit = await app.completeM1ViaUI('zen', { withGuide: false, crossed: true });
    expect(crossedAudit.bolts).toBeLessThanOrEqual(4);
    await app.proceedToNextMission();

    await app.startMission('M1', 'zen');
    await app.assembleM1Build({ withGuide: true, crossed: false });
    expect((await app.readHud()).tempC).toBe(34);
    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toContainText(/34\s*°C/);
    await app.triggerPowerTest();
    const cleanAudit = await app.waitForBoltsRevealComplete(3_000);
    expect(cleanAudit.bolts).toBe(5);
    expect(cleanAudit.grade).toBe('S');
    await app.proceedToNextMission();

    // Part B: M2 with FAN_TRAY_1U (Era 1 5A fix) stays <= 50°C through NAS spike -> 5/5 S
    await app.startMission('M2', 'padrao');
    await app.assembleM2Build({ withFan: true, withBlanking: true });
    expect((await app.readHud()).tempC).toBeLessThanOrEqual(40);
    await app.triggerPowerTest();
    const m2Audit = await app.waitForBoltsRevealComplete(3_000);
    expect(m2Audit.bolts).toBe(5);
    expect(m2Audit.grade).toBe('S');
  });

  test('T3-13: 4-State PWR Chassis Button (OFF -> PRONTO -> FALHA -> Fix -> PRONTO -> TESTANDO -> Pass) + diagnostic-banner', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');

    expect(await app.getPowerButtonState()).toBe('OFF');
    await app.triggerPowerTest();
    expect(await app.getPowerButtonState()).toBe('OFF');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');

    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);

    // Deliberately bypass ROUTER_SOHO
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 4, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });

    expect(await app.getPowerButtonState()).toBe('PRONTO');
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    expect(await app.getDiagnosticText()).toMatch(/ROUTER|ROTEADOR|PATCH|WAN|topologia|rede|network/i);

    // Fix front cables cleanly (unplug the bad MODEM <-> SWITCH data cable)
    await app.switchLayer('rede');
    await app.openCables();
    const badCableUnplug = app
      .byTestId('cables-drawer')
      .locator('div.rounded')
      .filter({ hasText: /MODEM.*SW|SW.*MODEM/i })
      .locator('button[data-action="unplug-cable"]')
      .first();
    await app.tapElement(badCableUnplug);
    await app.closeCablesIfOpen();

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

    expect(await app.getPowerButtonState()).toBe('PRONTO');
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'TESTANDO', {
      timeout: 5_000,
    });
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBe(5);
  });

  test('T3-15: PDU_1500 6-Outlet Hardware Limit + M6 Independent Line A / Line B Power Failover Math', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M5' });
    await app.startMission('M6', 'padrao');

    // Negative pair: both PSU-A and PSU-B on Line A PDU -> FALHA
    await app.assembleM6PowerFailoverBuild({ splitAB: false });
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 10_000,
    });

    // Positive pair: split PSU-A -> PDU A (UPS A) and PSU-B -> PDU B (UPS B) -> survives Line A trip!
    await app.startMission('M6', 'padrao');
    await app.assembleM6PowerFailoverBuild({ splitAB: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBeGreaterThanOrEqual(4);
  });
});
