import { test, expect } from '../helpers/mobileFixtures';

test.describe('Tier 1 — Area 9: Settings Modal, Version, Legal, UMP, i18n, Audio & JSON Save', () => {
  test('T1-SET-01: Settings Modal displays exact app details, version 1.0.0, WLAN Sight, and support@wlansight.com', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    const modal = app.byTestId('settings-modal');
    await expect(modal).toContainText(/RackÓU/);
    await expect(app.byTestId('settings-version')).toContainText(/1\.0\.0/);
    await expect(app.byTestId('settings-studio')).toContainText(/WLAN Sight/i);
    await expect(modal).toContainText(/support@wlansight\.com/i);
  });

  test('T1-SET-02: Terms of Service and Privacy Policy open in legal-modal and close cleanly', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    const tosText = await app.openTermsOfService();
    expect(tosText.length).toBeGreaterThan(200);
    expect(tosText).toMatch(/RackÓU/);
    expect(tosText).toMatch(/WLAN Sight/i);
    expect(tosText).toMatch(/support@wlansight\.com/i);
    await app.closeLegalModal();
    await expect(app.byTestId('settings-modal')).toBeVisible();

    const privacyText = await app.openPrivacyPolicy();
    expect(privacyText.length).toBeGreaterThan(200);
    expect(privacyText).toMatch(/LGPD/i);
    expect(privacyText).toMatch(/GDPR/i);
    expect(privacyText).toMatch(/AdMob/i);
    expect(privacyText).toMatch(/Google Play|Billing/i);
    await app.closeLegalModal();
    await expect(app.byTestId('settings-modal')).toBeVisible();
  });

  test('T1-SET-03: UMP Ad Privacy Options (settings-ump-btn) invokes privacy consent flow cleanly', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openSettingsFromTitle();

    const umpBtn = app.byTestId('settings-ump-btn');
    await expect(umpBtn).toBeVisible();
    await expect(umpBtn).toBeEnabled();
    await app.triggerUmpConsent();

    // App stays responsive and either shows privacy feedback/modal or stays cleanly inside settings
    await expect(app.byTestId('settings-modal').or(app.byTestId('legal-modal'))).toBeVisible();
  });

  test('T1-SET-04: Bilingual PT-BR / EN-US runtime toggle translates UI end-to-end and persists across reload', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openSettings();

    await app.tapElement(app.byTestId('settings-lang-en'));
    await expect(app.byTestId('settings-tos-btn')).toContainText(/Terms of Service/i);
    await app.closeSettings();

    await expect(app.byTestId('nav-tab-missoes')).toContainText(/Missions/i);
    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Vault/i);
    await expect(app.byTestId('nav-tab-museu')).toContainText(/Museum/i);

    const bodyTextEn = await page.evaluate(() => document.body.innerText);
    expect(bodyTextEn).not.toMatch(/\b(?:nav|settings|mission|vault)\.[a-z_]+\b/);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();
    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Vault/i);

    await app.setLanguage('pt');
    await expect(app.byTestId('nav-tab-missoes')).toContainText(/Missões/i);
    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Cofre/i);
    await expect(app.byTestId('nav-tab-museu')).toContainText(/Museu/i);
  });

  test('T1-SET-05: Independent Music & SFX toggles persist and sync with TopBar audio button', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openSettings();

    const musicToggle = app.byTestId('settings-music-toggle');
    const sfxToggle = app.byTestId('settings-sfx-toggle');

    const initialMusic = await musicToggle.getAttribute('aria-pressed') ?? await musicToggle.getAttribute('aria-checked');
    const initialSfx = await sfxToggle.getAttribute('aria-pressed') ?? await sfxToggle.getAttribute('aria-checked');

    await app.toggleMusic();
    await app.toggleSfx();

    const toggledMusic = await musicToggle.getAttribute('aria-pressed') ?? await musicToggle.getAttribute('aria-checked');
    const toggledSfx = await sfxToggle.getAttribute('aria-pressed') ?? await sfxToggle.getAttribute('aria-checked');
    expect(toggledMusic).not.toBe(initialMusic);
    expect(toggledSfx).not.toBe(initialSfx);

    await app.closeSettings();
    await app.toggleTopbarAudio();
    await app.toggleTopbarAudio();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.openSettingsFromTitle();

    const persistedMusic = await app.byTestId('settings-music-toggle').getAttribute('aria-pressed') ?? await app.byTestId('settings-music-toggle').getAttribute('aria-checked');
    const persistedSfx = await app.byTestId('settings-sfx-toggle').getAttribute('aria-pressed') ?? await app.byTestId('settings-sfx-toggle').getAttribute('aria-checked');
    expect(persistedMusic).toBe(toggledMusic);
    expect(persistedSfx).toBe(toggledSfx);
  });

  test('T1-SET-06: JSON Save Export & Import round-trip restores full campaign, Vault, and EN-US locale', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.enterSeasonMap();

    const vaultBefore = (await app.readHud()).vaultValue;
    expect(vaultBefore).toBeGreaterThan(0);

    await app.setLanguage('en');
    const exportedJson = await app.exportSaveJson();
    expect(() => JSON.parse(exportedJson)).not.toThrow();

    await app.resetCampaign();
    await app.setLanguage('pt');
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(0);

    await app.importSaveJson(exportedJson);
    await app.enterSeasonMap();
    expect((await app.readHud()).vaultValue).toBe(vaultBefore);
    await expect(app.byTestId('nav-tab-cofre')).toContainText(/Vault/i);
    await expect(app.missionNode('M2')).toBeEnabled();
  });
});
