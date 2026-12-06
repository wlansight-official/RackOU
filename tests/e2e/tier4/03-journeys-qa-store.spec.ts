import fs from 'node:fs';
import path from 'node:path';
import {
  test,
  expect,
  assertNoUnicodeEmojis,
  assertNoHorizontalOverflow,
  assertMinTouchTarget,
  assertAllVisibleTestIdButtonsTouchTargets,
  assertNoExternalCdnRequests,
  assertNoBrokenImages,
} from '../helpers/mobileFixtures';
import {
  resolveRackouRoot,
  decodePngFile,
  auditFullBleedCorners,
  auditAdaptiveSafeZone,
  countDistinctSampledColors,
} from '../helpers/pngInspector';

test.describe('Tier 4 — Mobile QA Ergonomics & Google Play Store / Android API 36 Compliance', () => {
  test('T4-08 (Journey 8): Full-App Mobile Ergonomics, Zero-Emoji, Zero-Overflow, Zero-CDN & >=44px Touch Audit (390x844)', async ({
    app,
    page,
  }) => {
    test.setTimeout(90_000);
    const assertZeroExternal = await assertNoExternalCdnRequests(page, { blockExternal: true });

    const auditScreen = async (label: string): Promise<void> => {
      await assertNoUnicodeEmojis(page, label);
      await assertNoHorizontalOverflow(page, label);
      await assertNoBrokenImages(page, label);
    };

    // 1. Splash
    await app.goto('/');
    await expect(app.byTestId('splash-screen')).toBeVisible();
    await auditScreen('splash-screen');
    await app.skipSplashIfVisible();

    // 2. Title
    await auditScreen('title-screen');
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'title-play-btn',
      'title-settings-btn',
      'title-pro-btn',
    ]);

    // 3. Pro Store
    await app.openProStoreFromTitle();
    await auditScreen('pro-store-screen');
    await app.unlockSysAdminProViaUI();

    // 4. Sandbox
    await app.openSandboxFromTitle();
    await auditScreen('sandbox-screen');

    // 5. Season Map
    await app.gotoTitle();
    await app.enterSeasonMap();
    await auditScreen('season-map');
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'nav-tab-missoes',
      'nav-tab-rack',
      'nav-tab-cofre',
      'nav-tab-museu',
      'topbar-settings-btn',
      'topbar-audio-btn',
    ]);

    // 6. Briefing
    await app.openMissionBriefing('M1');
    await auditScreen('briefing-screen');
    await assertAllVisibleTestIdButtonsTouchTargets(page, [
      'mode-card-zen',
      'mode-card-padrao',
      'mode-card-plantao',
      'briefing-start-btn',
    ]);
    await app.selectMode('zen');
    await app.startBriefedMission();

    // 7. Rack Workspace (3 Layers) + Shop + Cables + Inspector
    await auditScreen('rack-workspace-rede');
    await assertMinTouchTarget(app.byTestId('pwr-button'), 44, 'pwr-button');

    await app.openShop();
    await auditScreen('shop-drawer');
    await app.closeShopIfOpen();

    await app.assembleM1Build({ withGuide: true });
    await app.switchLayer('rede');
    const modemPort = app.findPortInSlot('A', 6, { labelPattern: /WAN|LAN|OUT/i });
    await assertMinTouchTarget(modemPort, 44, 'rack port hitbox');

    await app.switchLayer('energia');
    await auditScreen('rack-workspace-energia');

    await app.switchLayer('ar');
    await auditScreen('rack-workspace-ar');

    await app.openCables();
    await auditScreen('cables-drawer');
    await app.closeCablesIfOpen();

    await app.inspectUnitAt('A', 6);
    await auditScreen('unit-inspector');
    await app.closeInspectorIfOpen();

    // 8. Contract Audit
    await app.triggerPowerTest();
    await app.waitForBoltsRevealComplete(3_000);
    await auditScreen('contract-audit');
    await app.proceedToNextMission();

    // 9. Vault
    await app.openVault();
    await auditScreen('vault-screen');

    // 10. Museum (all 3 tabs)
    await app.openMuseum('pecas');
    await auditScreen('museum-pecas');
    await app.tapElement(app.byTestId('museum-tab-conquistas'));
    await auditScreen('museum-conquistas');
    await app.tapElement(app.byTestId('museum-tab-cartao'));
    await auditScreen('museum-cartao');

    // 11. Settings & Legal Modals
    await app.openSettings();
    await auditScreen('settings-modal');
    await app.openTermsOfService();
    await auditScreen('legal-modal-tos');
    await app.closeLegalModal();

    assertZeroExternal();
  });

  test('T4-09 (Journey 9): Play Store Asset, Legal HTML, Android API 36 / Play Billing 8+ / AdMob UMP & CI Compliance Audit', async ({
    page,
  }) => {
    const root = resolveRackouRoot();

    // 1. Single-Source Config (app.config.json)
    const configPath = path.join(root, 'app.config.json');
    expect(fs.existsSync(configPath), `Missing ${configPath}`).toBe(true);
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      appName: string;
      studioName: string;
      supportEmail: string;
      packageId: string;
      versionName: string;
      versionCode: number;
      admob: {
        testAppId: string;
        testRewardedUnitId: string;
        useProductionIds: boolean;
      };
      billing: {
        skus: {
          sysadminPro: { id: string };
          cablesNeon: { id: string };
          themeRetro: { id: string };
        };
      };
    };

    expect(config.appName).toBe('RackÓU');
    expect(config.studioName).toBe('WLAN Sight');
    expect(config.supportEmail).toBe('support@wlansight.com');
    expect(config.packageId).toBe('com.wlansight.rackou');
    expect(config.versionName).toBe('1.0.0');
    expect(config.versionCode).toBe(1);
    expect(config.admob.testAppId).toBe('ca-app-pub-3940256099942544~3347511713');
    expect(config.admob.testRewardedUnitId).toBe('ca-app-pub-3940256099942544/5224354917');
    expect(config.admob.useProductionIds).toBe(false);
    expect(config.billing.skus.sysadminPro.id).toBe('rackou_sysadmin_pro');
    expect(config.billing.skus.cablesNeon.id).toBe('rackou_pack_cables_neon');
    expect(config.billing.skus.themeRetro.id).toBe('rackou_theme_retro');

    // 2. Binary PNG Audits: Full-Bleed 512x512, 1024x1024, 1024x500 Feature Graphic & 432x432 Adaptive Safe-Zone
    const icon512Path = path.join(root, 'store-assets', 'play-store-icon-512.png');
    expect(fs.existsSync(icon512Path), `Missing ${icon512Path}`).toBe(true);
    const icon512 = decodePngFile(icon512Path);
    expect(icon512.width).toBe(512);
    expect(icon512.height).toBe(512);
    const corners512 = auditFullBleedCorners(icon512, 5);
    expect(corners512.allOpaque, `512px icon corners not opaque: ${JSON.stringify(corners512.corners)}`).toBe(true);
    expect(corners512.anyPureBlack, `512px icon has pure black corners: ${JSON.stringify(corners512.corners)}`).toBe(false);
    expect(corners512.anyNearBlack, `512px icon has near-black corners: ${JSON.stringify(corners512.corners)}`).toBe(false);

    const icon1024Path = path.join(root, 'store-assets', 'app-icon-1024.png');
    expect(fs.existsSync(icon1024Path), `Missing ${icon1024Path}`).toBe(true);
    const icon1024 = decodePngFile(icon1024Path);
    expect(icon1024.width).toBe(1024);
    expect(icon1024.height).toBe(1024);
    const corners1024 = auditFullBleedCorners(icon1024, 5);
    expect(corners1024.allOpaque).toBe(true);
    expect(corners1024.anyPureBlack).toBe(false);
    expect(corners1024.anyNearBlack).toBe(false);

    const featureGraphicPath = path.join(root, 'store-assets', 'feature-graphic-1024x500.png');
    expect(fs.existsSync(featureGraphicPath), `Missing ${featureGraphicPath}`).toBe(true);
    const featureGraphic = decodePngFile(featureGraphicPath);
    expect(featureGraphic.width).toBe(1024);
    expect(featureGraphic.height).toBe(500);
    expect(auditFullBleedCorners(featureGraphic, 5).allOpaque).toBe(true);
    expect(countDistinctSampledColors(featureGraphic, 8)).toBeGreaterThan(5);

    const adaptiveDir = path.join(root, 'store-assets', 'android-adaptive');
    expect(fs.existsSync(adaptiveDir), `Missing ${adaptiveDir}`).toBe(true);
    const adaptiveFiles = fs.readdirSync(adaptiveDir);
    const fgFile = adaptiveFiles.find((f) => /foreground.*\.png$/i.test(f));
    const monoFile = adaptiveFiles.find((f) => /monochrome.*\.png$/i.test(f));
    const bgFile = adaptiveFiles.find((f) => /background.*\.png$/i.test(f));
    expect(fgFile, 'Missing adaptive foreground PNG').toBeDefined();
    expect(monoFile, 'Missing adaptive monochrome PNG').toBeDefined();
    expect(bgFile, 'Missing adaptive background PNG').toBeDefined();

    for (const layerFile of [fgFile!, monoFile!]) {
      const decoded = decodePngFile(path.join(adaptiveDir, layerFile));
      expect(decoded.width).toBe(432);
      expect(decoded.height).toBe(432);
      const safe = auditAdaptiveSafeZone(decoded, { alphaThreshold: 16, safeRadiusPx: 132 });
      expect(safe.totalVisiblePixels, `${layerFile} appears blank`).toBeGreaterThan(1000);
      expect(safe.maxVisibleRadiusPx, `${layerFile} exceeds 132px+2px AA safe zone`).toBeLessThanOrEqual(134.0);
      expect(safe.outsideSafeZoneRatio, `${layerFile} exceeds 0.5% outside 132px safe zone`).toBeLessThanOrEqual(0.005);
    }

    const bgDecoded = decodePngFile(path.join(adaptiveDir, bgFile!));
    expect(bgDecoded.width).toBe(432);
    expect(bgDecoded.height).toBe(432);
    expect(auditFullBleedCorners(bgDecoded, 5).allOpaque).toBe(true);

    // 3. PWA Manifest (public/manifest.webmanifest)
    const manifestPath = path.join(root, 'public', 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath), `Missing ${manifestPath}`).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      orientation?: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    expect(`${manifest.name} ${manifest.short_name}`).toMatch(/RackÓU/);
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation ?? '').toMatch(/portrait/i);
    expect(manifest.icons.some((i) => i.sizes.includes('192x192'))).toBe(true);
    expect(manifest.icons.some((i) => i.sizes.includes('512x512'))).toBe(true);
    expect(manifest.icons.some((i) => (i.purpose ?? '').includes('maskable'))).toBe(true);
    for (const icon of manifest.icons) {
      const relSrc = icon.src.replace(/^\/+/, '');
      expect(fs.existsSync(path.join(root, 'public', relSrc)), `Missing public/${relSrc}`).toBe(true);
    }

    // 4. Static Legal HTML & Play Store Release Guide (docs/)
    const privacyHtmlPath = path.join(root, 'docs', 'privacy-policy.html');
    const tosHtmlPath = path.join(root, 'docs', 'terms-of-service.html');
    const guidePath = path.join(root, 'PLAY_STORE_GUIDE.md');
    expect(fs.existsSync(privacyHtmlPath), `Missing ${privacyHtmlPath}`).toBe(true);
    expect(fs.existsSync(tosHtmlPath), `Missing ${tosHtmlPath}`).toBe(true);
    expect(fs.existsSync(guidePath), `Missing ${guidePath}`).toBe(true);

    await page.goto(`file://${privacyHtmlPath}`, { waitUntil: 'domcontentloaded' });
    const privDocText = await page.evaluate(() => document.body.innerText);
    expect(privDocText).toMatch(/RackÓU/);
    expect(privDocText).toMatch(/WLAN Sight/i);
    expect(privDocText).toMatch(/support@wlansight\.com/i);
    expect(privDocText).toMatch(/LGPD/i);
    expect(privDocText).toMatch(/GDPR/i);
    expect(privDocText).toMatch(/AdMob/i);
    expect(privDocText).toMatch(/Google Play/i);

    await page.goto(`file://${tosHtmlPath}`, { waitUntil: 'domcontentloaded' });
    const tosDocText = await page.evaluate(() => document.body.innerText);
    expect(tosDocText).toMatch(/RackÓU/);
    expect(tosDocText).toMatch(/WLAN Sight/i);
    expect(tosDocText).toMatch(/support@wlansight\.com/i);

    const guideText = fs.readFileSync(guidePath, 'utf8');
    expect(guideText).toMatch(/12\s*(testadores|testers)/i);
    expect(guideText).toMatch(/14\s*(dias|days)/i);

    // 5. Android API 36, Play Billing 8+, AdMob Manifest & Adaptive XML
    const appGradlePath = path.join(root, 'android', 'app', 'build.gradle');
    const varsGradlePath = path.join(root, 'android', 'variables.gradle');
    expect(fs.existsSync(appGradlePath), `Missing ${appGradlePath}`).toBe(true);
    const gradleCombined =
      fs.readFileSync(appGradlePath, 'utf8') +
      '\n' +
      (fs.existsSync(varsGradlePath) ? fs.readFileSync(varsGradlePath, 'utf8') : '');

    expect(gradleCombined).toMatch(/compileSdk(?:Version)?\s*[= ]+\s*36\b/);
    expect(gradleCombined).toMatch(/targetSdk(?:Version)?\s*[= ]+\s*36\b/);
    expect(gradleCombined).toMatch(/com\.wlansight\.rackou/);
    expect(gradleCombined).toMatch(/com\.android\.billingclient:billing(?:-ktx)?:(?:8\.|\$playBillingVersion)/);

    const manifestXmlPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
    expect(fs.existsSync(manifestXmlPath), `Missing ${manifestXmlPath}`).toBe(true);
    const manifestXml = fs.readFileSync(manifestXmlPath, 'utf8');
    expect(manifestXml).toMatch(/com\.google\.android\.gms\.ads\.APPLICATION_ID/);
    expect(manifestXml).toMatch(/portrait/i);

    const billingPluginPath = path.join(
      root,
      'android',
      'app',
      'src',
      'main',
      'java',
      'com',
      'wlansight',
      'rackou',
      'RackouBillingPlugin.kt',
    );
    expect(fs.existsSync(billingPluginPath), `Missing ${billingPluginPath}`).toBe(true);
    const billingKt = fs.readFileSync(billingPluginPath, 'utf8');
    expect(billingKt).toMatch(/BillingClient/);
    expect(billingKt).toMatch(/acknowledgePurchase/);
    expect(billingKt).toMatch(/queryPurchasesAsync/);

    const mainActivityPath = path.join(
      root,
      'android',
      'app',
      'src',
      'main',
      'java',
      'com',
      'wlansight',
      'rackou',
      'MainActivity.java',
    );
    expect(fs.existsSync(mainActivityPath), `Missing ${mainActivityPath}`).toBe(true);
    expect(fs.readFileSync(mainActivityPath, 'utf8')).toMatch(/RackouBillingPlugin|PlayBillingPlugin/);

    const launcherXmlPath = path.join(
      root,
      'android',
      'app',
      'src',
      'main',
      'res',
      'mipmap-anydpi-v26',
      'ic_launcher.xml',
    );
    expect(fs.existsSync(launcherXmlPath), `Missing ${launcherXmlPath}`).toBe(true);
    const launcherXml = fs.readFileSync(launcherXmlPath, 'utf8');
    expect(launcherXml).toMatch(/<foreground\b/);
    expect(launcherXml).toMatch(/<background\b/);
    expect(launcherXml).toMatch(/<monochrome\b/);

    // 6. GitHub Actions CI Workflow
    const ciPath = path.join(root, '.github', 'workflows', 'android-release.yml');
    expect(fs.existsSync(ciPath), `Missing ${ciPath}`).toBe(true);
    const ciText = fs.readFileSync(ciPath, 'utf8');
    expect(ciText).toMatch(/21/);
    expect(ciText).toMatch(/22/);
    expect(ciText).toMatch(/npm run build/);
    expect(ciText).toMatch(/cap sync android/);
    expect(ciText).toMatch(/assembleDebug/);
    expect(ciText).toMatch(/bundleRelease/);
  });
});
