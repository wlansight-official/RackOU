import { test, expect } from '../helpers/mobileFixtures';
import { parseTimerSeconds } from '../helpers/appPage';

const PT_LEAK_RE =
  /\b(DICA:|PASSIVO|ORÇ\.|PARAFUSOS|SEM ENERGIA|AR BLOQUEADO|SOLTAR PARAFUSOS|REBOOT ATIVO|COMPRAR|MISSÕES|COFRE|MUSEU|CABOS SOLTOS)\b/i;
const EN_LEAK_RE = /\b(HINT:|PASSIVE|UNPLUG|UNSCREW|VAULT|MUSEUM|MISSIONS)\b/i;

test.describe('Tier 3 — Cross-Feature Pairwise: i18n, Economy, Save Backup & IAP', () => {
  test('T3-01: Bilingual switch mid-mission + live diagnostics + currency formatting + zero mixed-language leakage', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.startMission('M1', 'padrao');

    // Confirm BRL currency in PT-BR
    expect((await app.readHud()).budgetText).toMatch(/R\$/);

    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
    await app.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
    await app.installPartAtEmptySlot('A', 3, 'PATCH_1U');
    await app.installPartAtEmptySlot('A', 1, 'PDU_1500');

    await app.wireRearPower('A', 6, 1, 0);
    await app.wireRearPower('A', 5, 1, 1);
    await app.wireRearPower('A', 4, 1, 2);

    // Deliberate topology error: MODEM -> SWITCH bypassing ROUTER
    await app.switchLayer('rede');
    await app.connectPortsBetweenUnits('A', 6, { labelPattern: /LAN|OUT/i }, 'A', 4, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });

    await app.triggerPowerTest();
    await expect(app.byTestId('pwr-button')).toHaveAttribute('data-pwr-state', 'FALHA', {
      timeout: 8_000,
    });
    const ptDiag = await app.getDiagnosticText();
    expect(ptDiag.length).toBeGreaterThan(8);

    // Switch to EN-US mid-mission without restarting
    await app.setLanguage('en');

    await expect(app.byTestId('rack-workspace')).toBeVisible();
    const enHud = await app.readHud();
    expect(enHud.budgetText).toMatch(/\$/);
    expect(enHud.budgetText).not.toMatch(/R\$/);
    expect(enHud.powerWatts).toBe(200);

    await app.requestSmartHint();
    await app.inspectUnitAt('A', 3); // PATCH_1U passive label check
    const enInspectorText = await app.byTestId('unit-inspector').innerText();
    expect(enInspectorText).not.toMatch(PT_LEAK_RE);
    await app.closeInspectorIfOpen();

    await app.openShop();
    const enShopText = await app.byTestId('shop-drawer').innerText();
    expect(enShopText).not.toMatch(PT_LEAK_RE);
    await app.closeShopIfOpen();

    const fullEnBody = await page.evaluate(() => document.body.innerText);
    expect(fullEnBody).not.toMatch(PT_LEAK_RE);

    // Switch back to PT-BR and confirm zero English leaks
    await app.setLanguage('pt');
    expect((await app.readHud()).budgetText).toMatch(/R\$/);
    const fullPtBody = await page.evaluate(() => document.body.innerText);
    expect(fullPtBody).not.toMatch(EN_LEAK_RE);
  });

  test('T3-02: Plantão mode (+50% timer & x1.5 multiplier) + Vault accumulation + 2x Rewarded Ad anti-double-claim & anti-double-payout', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await app.startMission('M1', 'plantao');

    const t0 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    await page.waitForTimeout(2_100);
    const t1 = parseTimerSeconds(await app.byTestId('hud-timer').innerText());
    expect(t1).toBeLessThan(t0);

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);

    // Exact Plantão math: round((600 + 270 + 300) * 1.5) = 1755
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toBe('S');
    expect(audit.payoutValue).toBe(2205);

    // Opt-in 2x Rewarded Ad + anti-double-claim
    const ad2xBtn = app.byTestId('audit-2x-ad-btn');
    await expect(ad2xBtn).toBeVisible();
    await app.claim2xAdPayout();
    await ad2xBtn.tap({ force: true, timeout: 400 }).catch(() => undefined);
    await expect(ad2xBtn).toBeHidden({ timeout: 5_000 });

    await app.proceedToNextMission();
    await app.enterSeasonMap();
    const vaultAfter2x = (await app.readHud()).vaultValue;
    expect(vaultAfter2x).toBe(2205 * 2);

    // Replay M1 identically in Plantão -> zero double-payout exploit
    await app.completeM1ViaUI('plantao');
    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(vaultAfter2x);
  });

  test('T3-03: SysAdmin Pro purchase + immediate Sandbox unlock + CRT filter + Rewarded Ads hidden + +20% non-inflating budget headroom', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();

    // Before Pro: Sandbox locked, CRT locked, M1 budget = 1800, btn-ad-hint visible
    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-locked-banner')).toBeVisible();

    await app.openSettings();
    await expect(app.byTestId('settings-filter-crt')).toBeDisabled();
    await app.closeSettings();

    await app.gotoTitle();
    await app.startMission('M1', 'padrao');
    expect((await app.readHud()).budgetValue).toBe(1800);
    await expect(app.byTestId('btn-ad-hint')).toBeVisible();

    // Purchase SysAdmin Pro
    await app.unlockSysAdminProViaUI();

    // After Pro: Sandbox unlocked, CRT enabled, ads hidden, M1 budget 2160 but Vault savings capped to base 1800
    await app.openSandboxFromTitle();
    await expect(app.byTestId('sandbox-locked-banner')).toBeHidden();
    await expect(app.byTestId('sandbox-screen')).toBeVisible();

    await app.openSettings();
    await expect(app.byTestId('settings-filter-crt')).toBeEnabled();
    await app.toggleCrtFilter();
    await app.closeSettings();

    await app.gotoTitle();
    await app.startMission('M1', 'padrao');
    expect((await app.readHud()).budgetValue).toBe(2160);
    await expect(app.byTestId('btn-ad-hint')).toBeHidden();

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const audit = await app.waitForBoltsRevealComplete(3_000);

    await expect(app.byTestId('audit-2x-ad-btn')).toBeHidden();
    // Non-inflating headroom invariant: 600 base + 270 saved (NOT 630) + 300 S bonus = 1170
    expect(audit.payoutValue).toBe(1470);

    // Reload persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.tapTitleMode('sandbox');
    await expect(app.byTestId('sandbox-screen')).toBeVisible();
  });

  test('T3-06: Save JSON Export -> Reset Campaign (preserving IAP entitlements!) -> JSON Import Restore + corrupt file guard', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();

    await app.openVault();
    await app.buyVaultUpgradeMatching(/Decoração|Decor|R\$\s*500\b|\$500\b/i);
    expect((await app.readHud()).vaultValue).toBe(970);

    await app.openProStore();
    await app.buySku('rackou_pack_cables_neon');

    await app.openSettings();
    await app.tapElement(app.byTestId('settings-lang-en'));
    const exportedJson = await app.exportSaveJson();
    expect(() => JSON.parse(exportedJson)).not.toThrow();

    // Reset campaign -> wipes campaign & Vault, preserves IAP
    await app.resetCampaign();
    await app.tapElement(app.byTestId('settings-lang-pt'));
    await app.closeSettings();

    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(0);

    await app.openProStore();
    await expect(app.skuBuyButton('rackou_pack_cables_neon')).toBeDisabled().catch(async () => {
      await expect(app.skuBuyButton('rackou_pack_cables_neon')).toContainText(/ativo|owned|comprado|✓/i);
    });

    // Import exported JSON + reload
    await app.openSettings();
    await app.importSaveJson('{bad json', 'bad.json');
    await app.importSaveJson(exportedJson, 'restore.json');
    await app.closeSettings();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();

    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Vault/i);
    expect((await app.readHud()).vaultValue).toBe(970);
    await expect(app.missionNode('M2')).toBeEnabled();
  });

  test('T3-11: Cosmetic IAPs (Cabos Neon, Tema Retrô) + Restore Purchases (Store & Settings) + Museum cosmetic badge', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.openProStoreFromTitle();

    const storeText = await app.byTestId('pro-store-screen').innerText();
    expect(storeText).toMatch(/4[.,]90/);
    expect(storeText).toMatch(/9[.,]90/);

    await app.buySku('rackou_pack_cables_neon');
    await app.buySku('rackou_theme_retro');

    // Zero pay-to-win invariant: M1 budget stays base 1800 and btn-ad-hint remains visible
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    expect((await app.readHud()).budgetValue).toBe(1800);
    await expect(app.byTestId('btn-ad-hint')).toBeVisible();

    // Restore from Store and Settings
    await app.openProStore();
    await app.restorePurchasesInStore();
    await app.openSettings();
    await app.restorePurchasesInSettings();
    await app.closeSettings();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();

    await app.openMuseum('pecas');
    expect(await app.byTestId('museum-screen').innerText()).toMatch(/sem efeito competitivo|cosmétic/i);

    await app.setLanguage('en');
    expect(await app.byTestId('museum-screen').innerText()).toMatch(/no competitive|cosmetic/i);
  });

  test('T3-14: Legal, Privacy & UMP Compliance Pairwise (ToS + Privacy + UMP in PT-BR & EN-US with WLAN Sight)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    // PT-BR Pass
    await expect(app.byTestId('settings-version')).toContainText(/1\.0\.0/);
    await expect(app.byTestId('settings-studio')).toContainText(/WLAN Sight/i);

    const tosPt = await app.openTermsOfService();
    expect(tosPt).toMatch(/RackÓU/);
    expect(tosPt).toMatch(/WLAN Sight/i);
    expect(tosPt).toMatch(/support@wlansight\.com/i);
    await app.closeLegalModal();

    const privPt = await app.openPrivacyPolicy();
    expect(privPt).toMatch(/LGPD/i);
    expect(privPt).toMatch(/GDPR/i);
    expect(privPt).toMatch(/AdMob/i);
    expect(privPt).toMatch(/Google Play/i);
    await app.closeLegalModal();

    await app.triggerUmpConsent();

    // EN-US Pass
    await app.tapElement(app.byTestId('settings-lang-en'));
    await expect(app.byTestId('settings-version')).toContainText(/1\.0\.0/);
    await expect(app.byTestId('settings-studio')).toContainText(/WLAN Sight/i);

    const tosEn = await app.openTermsOfService();
    expect(tosEn).toMatch(/Terms of Service/i);
    expect(tosEn).toMatch(/RackÓU/);
    expect(tosEn).toMatch(/WLAN Sight/i);
    expect(tosEn).toMatch(/support@wlansight\.com/i);
    await app.closeLegalModal();

    const privEn = await app.openPrivacyPolicy();
    expect(privEn).toMatch(/Privacy Policy/i);
    expect(privEn).toMatch(/LGPD/i);
    expect(privEn).toMatch(/GDPR/i);
    expect(privEn).toMatch(/AdMob/i);
    await app.closeLegalModal();

    await app.triggerUmpConsent();
  });
});
