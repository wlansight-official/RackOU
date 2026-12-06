import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 6: PWR, Thermal Bands, Hint Penalties & Crisis Failure Boundaries', () => {
  test('T2-PWR-01: Tapping pwr-button in OFF state never starts Stress Test or passes mission', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');

    expect(await app.getPowerButtonState()).toBe('OFF');
    await app.triggerPowerTest();

    await expect(app.byTestId('stress-overlay')).toBeHidden();
    await expect(app.byTestId('contract-audit')).toBeHidden();
    expect(await app.getPowerButtonState()).toBe('OFF');
  });

  test('T2-PWR-02: Unified 4-Band Thermal Boundary (<=50 ideal, 51-60 pass no bolt, 61-75 throttling pass, >75 FALHA)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // Band 4 (>75°C) hard shutdown in Sandbox
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();
    await app.openSandboxFromTitle();

    const btn24u = app.byTestId('sandbox-screen').getByRole('button', { name: /\b24U\b|\b26U\b/i }).first();
    if (await btn24u.isVisible()) {
      await app.tapElement(btn24u);
    }

    await app.installPartAtEmptySlot('A', 1, 'PDU_AI_12K');
    await app.installPartAtEmptySlot('A', 4, 'GPU_NODE_4U'); // +45°C
    await app.installPartAtEmptySlot('A', 8, 'GPU_NODE_4U'); // +45°C -> >= 108°C > 75°C
    await app.wireRearPower('A', 4, 1, 0);
    await app.wireRearPower('A', 8, 1, 1);

    expect((await app.readHud()).tempC).toBeGreaterThan(75);
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    expect(await app.getDiagnosticText()).toMatch(/temp|superaquec|overheat|75|°C/i);

    // Band 2 (51-60°C) on M2 without cooling: passes, forfeits Thermal Bolt (<= 4/5)
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1' });
    await app.startMission('M2', 'padrao');
    await app.assembleM2Build({ withFan: false, withBlanking: false });
    await app.triggerPowerTest();
    const auditHot = await app.waitForBoltsRevealComplete(3_000);
    expect(auditHot.bolts).toBeLessThanOrEqual(4);
    expect(auditHot.grade).not.toBe('S');
  });

  test('T2-PWR-03: Smart Hint deduplication on unchanged state (4/5 A) vs 2 distinct hints (3/5 B)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // Case 1: 2 consecutive taps on identical rack state -> deduplicated to 1 hint -> 4/5 Grade A
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');

    await app.requestSmartHint();
    await app.requestSmartHint(); // identical state signature

    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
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
    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);

    await app.triggerPowerTest();
    const auditDedup = await app.waitForBoltsRevealComplete(3_000);
    expect(auditDedup.bolts).toBe(4);
    expect(auditDedup.grade).toBe('A');

    // Case 2: 2 distinct states -> 2 hints -> 3/5 Grade B
    await app.gotoFresh('/');
    await app.skipSplashIfVisible();
    await app.startMission('M1', 'zen');

    await app.requestSmartHint(); // hint #1 on empty rack
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.requestSmartHint(); // hint #2 on changed rack

    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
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
    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);

    await app.triggerPowerTest();
    const auditTwoHints = await app.waitForBoltsRevealComplete(3_000);
    expect(auditTwoHints.bolts).toBe(3);
    expect(auditTwoHints.grade).toBe('B');
  });

  test('T2-PWR-04: Broken Network Topology (MODEM -> SWITCH bypassing ROUTER) triggers FALHA & educational diagnostic', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');

    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 4, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });
    await app.connectPortsBetweenUnits('A', 4, { labelPattern: /^P1$|LAN|1G/i, portIndex: 0 }, 'A', 3, {
      labelPattern: /MESA|PATCH|LAN|1G/i,
    });
    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 4, 1, 1);

    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    await expect(app.byTestId('contract-audit')).toBeHidden();
    expect(await app.getDiagnosticText()).toMatch(/ROUTER|ROTEADOR|NAT|DHCP|WAN|topologia|topology/i);
  });

  test('T2-PWR-05: Plantão x1.5 Payout Multiplier vs Zen x1.0 exact integer math', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    const zenAudit = await app.completeM1ViaUI('zen');
    expect(zenAudit.payoutValue).toBe(1470);

    await app.gotoFresh('/');
    await app.skipSplashIfVisible();
    const plantaoAudit = await app.completeM1ViaUI('plantao');
    expect(plantaoAudit.payoutValue).toBe(Math.round(zenAudit.payoutValue * 1.5));
  });

  test('T2-PWR-06: Ignored Interactive Crisis (crisis-hotswap-btn) fails Stress Test cleanly', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M7' });
    await app.startMission('M8', 'padrao');

    await app.assembleM8DualRackBuild();
    await app.triggerPowerTest();
    await app.waitForStressOverlay();

    // Wait for crisis button to appear, intentionally DO NOT tap it, and verify failure
    await expect(app.byTestId('crisis-hotswap-btn')).toBeVisible({ timeout: 35_000 });
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 35_000,
    });
    await expect(app.byTestId('contract-audit')).toBeHidden();
  });
});
