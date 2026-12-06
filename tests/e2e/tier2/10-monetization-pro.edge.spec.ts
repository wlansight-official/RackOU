import { test, expect, assertNoExternalCdnRequests } from '../helpers/mobileFixtures';

test.describe('Tier 2 — Area 10: Ethical Monetization & Pro Store Boundaries', () => {
  test('T2-MON-01: SysAdmin Pro +20% Contract Budget is non-inflating headroom (PROJECT.md Feature #10)', async ({
    app,
  }) => {
    test.setTimeout(90_000);
    // 1. Free baseline payout
    await app.gotoTitle();
    const freeAudit = await app.completeM1ViaUI('zen');
    expect(freeAudit.payoutValue).toBe(1470);

    // 2. Fresh session with SysAdmin Pro: budget = 2160 (+20%), payout MUST still be 1170 (not 1530)
    await app.gotoFresh('/');
    await app.skipSplashIfVisible();
    await app.unlockSysAdminProViaUI();

    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    expect((await app.readHud()).budgetValue).toBe(2160);

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    const proAudit = await app.waitForBoltsRevealComplete(3_000);
    expect(proAudit.payoutValue).toBe(freeAudit.payoutValue);
  });

  test('T2-MON-02: Rapid double-tap on audit-2x-ad-btn cannot triple/quadruple payout', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    const audit = await app.completeM1ViaUI('zen');

    const adBtn = app.byTestId('audit-2x-ad-btn');
    await expect(adBtn).toBeVisible();
    await adBtn.tap();
    await adBtn.tap({ force: true, timeout: 400 }).catch(() => undefined);
    await expect(adBtn).toBeHidden({ timeout: 5_000 });

    await app.proceedToNextMission();
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(audit.payoutValue * 2);
  });

  test('T2-MON-03: Owning SysAdmin Pro hides all Rewarded Ad prompts (btn-ad-hint & audit-2x-ad-btn)', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.unlockSysAdminProViaUI();

    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await expect(app.byTestId('btn-ad-hint')).toBeHidden();

    await app.assembleM1Build({ withGuide: true });
    await app.triggerPowerTest();
    await app.waitForBoltsRevealComplete(3_000);

    await expect(app.byTestId('audit-2x-ad-btn')).toBeHidden();
  });

  test('T2-MON-04: Duplicate IAP purchase clicks are idempotent and preserve all entitlements', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openProStoreFromTitle();

    const proBtn = app.skuBuyButton('rackou_sysadmin_pro');
    const neonBtn = app.skuBuyButton('rackou_pack_cables_neon');

    await app.tapElement(proBtn);
    await app.tapElement(neonBtn);

    await proBtn.tap({ force: true, timeout: 400 }).catch(() => undefined);
    await neonBtn.tap({ force: true, timeout: 400 }).catch(() => undefined);

    await expect(proBtn).toBeDisabled().catch(async () => {
      await expect(proBtn).toContainText(/ativo|owned|comprado|✓/i);
    });
    await expect(neonBtn).toBeDisabled().catch(async () => {
      await expect(neonBtn).toContainText(/ativo|owned|comprado|✓/i);
    });
  });

  test('T2-MON-05: Dev AdMob Test-ID Safety & Offline Ad-Free Graceful Degradation', async ({
    app,
    page,
  }) => {
    const assertZeroExternal = await assertNoExternalCdnRequests(page, { blockExternal: true });

    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.requestAdHint();
    await expect(app.byTestId('diagnostic-banner')).toBeVisible();

    await app.openProStore();
    await app.restorePurchasesInStore();
    assertZeroExternal();
  });
});
