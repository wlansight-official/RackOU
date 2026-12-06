import { test, expect } from '../helpers/mobileFixtures';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 6: 4-State PWR, Cascading Boot, Stress, 5 Golden Bolts & Hints', () => {
  test('T1-PWR-01: pwr-button exhibits all 4 exact data-pwr-state values (OFF, PRONTO, FALHA, TESTANDO)', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');

    // 1. OFF on empty rack
    expect(await app.getPowerButtonState()).toBe('OFF');

    // 2. PRONTO -> FALHA when powered but incomplete network
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');
    await app.wireRearPower('A', 6, 1, 0);
    expect(await app.getPowerButtonState()).toBe('PRONTO');

    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    await expect(app.byTestId('diagnostic-banner')).toBeVisible();

    // 3. Complete valid M1 -> PRONTO -> TESTANDO
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 2, 'GUIDE_1U');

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
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);

    expect(await app.getPowerButtonState()).toBe('PRONTO');
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'TESTANDO', {
      timeout: 5_000,
    });
  });

  test('T1-PWR-02: Cascading boot & stress-overlay execute and transition to contract-audit on valid build', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');
    await app.assembleM1Build({ withGuide: true });

    await app.triggerPowerTest();
    await app.waitForStressOverlay();
    await expect(app.byTestId('stress-overlay')).toContainText(/Segunda|Monday|9h|9:00|Boot|Stress|Teste/i);

    await app.waitForContractAudit();
    await expect(app.byTestId('stress-overlay')).toBeHidden();
  });

  test('T1-PWR-03: 5 Golden Bolts incremental reveal (~2.5s) maps 5/5 -> S and credits audit-payout to Vault', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.assembleM1Build({ withGuide: true });

    await app.triggerPowerTest();
    await app.waitForContractAudit();

    // Immediately on mount, incremental reveal has not reached 5/5 yet
    const immediateAudit = await app.readAudit();
    expect(immediateAudit.bolts).toBeLessThan(5);

    await page.waitForTimeout(3_000);
    const finalAudit = await app.readAudit();
    expect(finalAudit.bolts).toBe(5);
    expect(finalAudit.grade).toBe('S');
    expect(finalAudit.grade).not.toContain('S+');
    expect(finalAudit.payoutValue).toBe(1470);

    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(1470);
  });

  test('T1-PWR-04: Smart Hint (btn-smart-hint) displays contextual diagnostic guidance in diagnostic-banner', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.requestSmartHint();

    const text = await app.getDiagnosticText();
    expect(text.length).toBeGreaterThan(10);
    expect(text).toMatch(/ROUTER|ROTEADOR|PDU|SWITCH|PATCH|ENERGIA|POWER|CABO|CABLE/i);
  });

  test('T1-PWR-05: Opt-in Rewarded-Ad Hint (btn-ad-hint) gives guidance with ZERO Golden Bolt penalty', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.requestAdHint();
    const hintText = await app.getDiagnosticText();
    expect(hintText.length).toBeGreaterThan(8);

    // Finish optimal M1 build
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
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toBe('S');
  });

  test('T1-PWR-06: Interactive Crisis Button (crisis-hotswap-btn) stabilizes Stress Test & Next Mission advances', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M7' });
    await app.startMission('M8', 'padrao');

    await app.assembleM8DualRackBuild();
    await app.triggerPowerTest();
    await app.waitForStressOverlay();

    await app.tapCrisisHotSwap(35_000);
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBeGreaterThanOrEqual(1);

    await app.proceedToNextMission();
    await expect(app.byTestId('season-map').or(app.byTestId('briefing-screen'))).toBeVisible({
      timeout: 8_000,
    });
  });
});
