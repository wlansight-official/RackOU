import { test, expect } from '../helpers/mobileFixtures';
import { parseTimerSeconds } from '../helpers/appPage';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

const PT_LEAK_RE =
  /\b(DICA:|PASSIVO|ORÇ\.|PARAFUSOS|SEM ENERGIA|AR BLOQUEADO|SOLTAR PARAFUSOS|REBOOT ATIVO|MISSÕES|COFRE|MUSEU)\b/i;

test.describe('Tier 4 — Real-World Core Player Journeys', () => {
  test('T4-01 (Journey 1): Full First-Time Player Journey (Cold Launch -> M1 5/5 S -> Vault Upgrade -> Settings Legal/Version)', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    // 1. Cold Launch & Splash
    await app.goto('/');
    await expect(app.byTestId('splash-screen')).toBeVisible();
    await expect(app.byTestId('splash-mini-rack')).toBeVisible();
    await app.skipSplashIfVisible();

    // 2. Title Screen with official logo
    await expect(app.byTestId('title-screen')).toBeVisible();
    const logoLoaded = await app.byTestId('title-logo').evaluate((el) => {
      const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
      return img ? img.complete && img.naturalWidth > 0 : el.getBoundingClientRect().width > 60;
    });
    expect(logoLoaded).toBe(true);
    await app.enterSeasonMap();

    // 3. Season Map -> M1 Briefing (Padrão)
    await expect(app.missionNode('M1')).toBeEnabled();
    await app.openMissionBriefing('M1');
    await expect(app.byTestId('briefing-screen')).toContainText(/6U/i);
    await expect(app.byTestId('briefing-screen')).toContainText(/1[.,]800|1800/);
    await app.selectMode('padrao');
    await app.startBriefedMission();

    // 4. Organic M1 Assembly (Tap empty slot Ux -> Shop Auto-Install) + 3-Layer Cabling
    await app.assembleM1Build({ withGuide: true, crossed: false });
    const hud = await app.readHud();
    expect(hud.budgetValue).toBe(270);
    expect(hud.powerWatts).toBe(200);
    expect(hud.tempC).toBe(34);

    await app.switchLayer('ar');
    await expect(app.byTestId('rack-workspace')).toContainText(/25\s*°C/);
    await expect(app.byTestId('rack-workspace')).toContainText(/34\s*°C/);

    // 5. PWR Boot, Stress & ~2.5s Incremental Golden Bolts Reveal
    expect(await app.getPowerButtonState()).toBe('PRONTO');
    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'TESTANDO', {
      timeout: 5_000,
    });
    await app.waitForContractAudit();
    const immediateBolts = (await app.readAudit()).bolts;
    expect(immediateBolts).toBeLessThan(5);

    await page.waitForTimeout(3_000);
    const finalAudit = await app.readAudit();
    expect(finalAudit.bolts).toBe(5);
    expect(finalAudit.grade).toBe('S');
    expect(finalAudit.payoutValue).toBe(1470);

    // 6. Progression & Vault Purchase
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    await expect(app.missionNode('M1')).toContainText(/\bS\b|5/);
    await expect(app.missionNode('M2')).toBeEnabled();

    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(1470);
    await app.buyVaultUpgradeMatching(/Decoração|Decor|R\$\s*500\b|\$500\b/i);
    expect((await app.readHud()).vaultValue).toBe(970);

    // 7. Settings Legal & Version Verification
    await app.openSettings();
    await expect(app.byTestId('settings-version')).toContainText(/1\.0\.0/);
    await expect(app.byTestId('settings-studio')).toContainText(/WLAN Sight/i);
    const tosText = await app.openTermsOfService();
    expect(tosText).toMatch(/RackÓU/);
    expect(tosText).toMatch(/support@wlansight\.com/i);
    await app.closeLegalModal();
  });

  test('T4-02 (Journey 2): Rescue & Reboot Technician Journey (M4 Messy Rack -> DDoS Stress Pass -> M5 Unlock)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M3' });

    await app.startMission('M4', 'padrao');
    const budgetStart = (await app.readHud()).budgetValue;
    expect(budgetStart).toBe(10500);

    // Identify frozen unit, verify locked eject, reboot, clear tangled cables, rebuild & pass
    const frozenU = await app.findFrozenSlotInRack('A', 18);
    await app.inspectUnitAt('A', frozenU);
    await expect(app.byTestId('inspector-eject-btn')).toBeDisabled();
    await app.closeInspectorIfOpen();

    await app.resolveM4RescueBuild();
    expect((await app.readHud()).budgetValue).toBeLessThanOrEqual(budgetStart);

    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBeGreaterThanOrEqual(4);

    await app.proceedToNextMission();
    await app.enterSeasonMap();
    await expect(app.missionNode('M5')).toBeEnabled();
  });

  test('T4-03 (Journey 3): Bilingual Switch & Offline Backup/Restore Journey (PT-BR -> EN-US -> Export -> Reset -> Import -> Reload)', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    // 1. Start in PT-BR, clear M1, buy cosmetic IAP
    await app.gotoTitle();
    const audit = await app.completeM1ViaUI('zen');
    expect(audit.payoutValue).toBe(1470);
    await app.proceedToNextMission();

    await app.openProStore();
    await app.buySku('rackou_pack_cables_neon');

    // 2. Switch to EN-US and walk Hub screens verifying zero PT-BR leaks
    await app.setLanguage('en');
    await app.enterSeasonMap();
    await app.openVault();
    await app.openMuseum('pecas');
    const enBody = await page.evaluate(() => document.body.innerText);
    expect(enBody).not.toMatch(PT_LEAK_RE);

    // 3. Export Save JSON -> Reset Campaign (confirm IAP survives) -> Switch PT-BR -> Import -> Reload
    const backupJson = await app.exportSaveJson();
    expect(() => JSON.parse(backupJson)).not.toThrow();

    await app.resetCampaign();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(0);

    await app.openProStore();
    await expect(app.skuBuyButton('rackou_pack_cables_neon')).toBeDisabled().catch(async () => {
      await expect(app.skuBuyButton('rackou_pack_cables_neon')).toContainText(/ativo|owned|comprado|✓/i);
    });

    await app.setLanguage('pt');
    await app.importSaveJson(backupJson, 'journey3-backup.json');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();

    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Vault/i);
    expect((await app.readHud()).vaultValue).toBe(1470);
    await expect(app.missionNode('M2')).toBeEnabled();
  });

  test('T4-07 (Journey 7): Plantão High-Stakes Career & Vault Progression Journey (x1.5 -> Cable Tester -> Reload -> Anti-Double-Payout)', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await app.startMission('M1', 'plantao');

    const t0 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    await page.waitForTimeout(1_500);
    const t1 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    expect(t1).toBeLessThan(t0);

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toBe('S');
    expect(audit.payoutValue).toBe(2205);

    await app.proceedToNextMission();
    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(2205);

    // Purchase Cable Tester (R$ 1.500 -> leaves R$ 255)
    await app.buyVaultUpgradeMatching(/Testador|Cable Tester|1[.,]500/i);
    expect((await app.readHud()).vaultValue).toBe(705);

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();
    await app.openVault();
    expect((await app.readHud()).vaultValue).toBe(705);

    // Replay M1 in Plantão with identical 5/5 S -> zero double-payout exploit
    await app.completeM1ViaUI('plantao');
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(705);
  });
});
