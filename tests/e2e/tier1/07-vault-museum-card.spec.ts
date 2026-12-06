import { test, expect } from '../helpers/mobileFixtures';
import { decodePngBuffer, countDistinctSampledColors } from '../helpers/pngInspector';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 1 — Area 7: Company Vault (Cofre) & Hardware Museum / Free Rack Card', () => {
  test('T1-VLT-01: Vault screen renders persistent balance, pixel-art IT Room diorama, and all 6 upgrades', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openVault();

    const vault = app.byTestId('vault-screen');
    await expect(vault).toBeVisible();
    await expect(app.byTestId('hud-vault')).toBeVisible();

    const diorama = vault.locator('svg, canvas').first();
    await expect(diorama).toBeVisible();
    const box = await diorama.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(80);
    expect(box!.height).toBeGreaterThan(50);

    await expect(app.vaultUpgradeButtons()).toHaveCount(6);
    const vaultText = await vault.innerText();
    expect(vaultText).toMatch(/500/);
    expect(vaultText).toMatch(/1[.,]500/);
    expect(vaultText).toMatch(/3[.,]000/);
    expect(vaultText).toMatch(/4[.,]500/);
    expect(vaultText).toMatch(/8[.,]000/);
    expect(vaultText).toMatch(/12[.,]000/);
  });

  test('T1-VLT-02: Purchasing an affordable Vault upgrade deducts balance, marks owned, and persists across reload', async ({
    app,
    page,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.openVault();

    const vaultBefore = (await app.readHud()).vaultValue;
    expect(vaultBefore).toBeGreaterThanOrEqual(500);

    await app.buyVaultUpgradeMatching(/Decoração|Decor|R\$\s*500\b|\$500\b|Sala/i);
    const vaultAfter = (await app.readHud()).vaultValue;
    expect(vaultAfter).toBe(vaultBefore - 500);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.skipSplashIfVisible();
    await app.enterSeasonMap();
    await app.openVault();

    expect((await app.readHud()).vaultValue).toBe(vaultAfter);
    const vaultText = await app.byTestId('vault-screen').innerText();
    expect(vaultText).toMatch(/1\/4|2\.000|TENHO|OWNED|ADQUIRIDO|✓/i);
  });

  test('T1-VLT-03: Purchasing functional Vault tool (Auto-Snap Pro) enables cables-autosnap-btn in CablesDrawer', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1', vaultBalance: 15_000 });
    await app.enterSeasonMap();
    await app.openVault();

    await app.buyVaultUpgradeMatching(/Auto-Snap|12[.,]000/i);
    expect((await app.readHud()).vaultValue).toBe(3_000);

    await app.startMission('M1', 'zen');
    await app.assembleM1Build({ withGuide: true });
    await app.openCables();

    const autoSnapBtn = app.byTestId('cables-autosnap-btn');
    await expect(autoSnapBtn).toBeVisible();
    await expect(autoSnapBtn).toBeEnabled();
    await app.tapElement(autoSnapBtn);
    await expect(app.byTestId('cables-drawer')).toBeVisible();
  });

  test('T1-VLT-04: Hardware Museum switches across PEÇAS (15 relics), CONQUISTAS (achievements + 7-day streak), and CARTÃO', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openMuseum('pecas');

    const museum = app.byTestId('museum-screen');
    const pecasText = await museum.innerText();
    expect(pecasText).toMatch(/cosmétic|cosmetic|sem efeito competitivo|no competitive/i);

    await app.tapElement(app.byTestId('museum-tab-conquistas'));
    const conquistasText = await museum.innerText();
    expect(conquistasText).toMatch(/Sexta|Friday|Abraçadeira|Velcro|Zero Downtime|Água|Water/i);
    expect(conquistasText).toMatch(/7|sequência|streak/i);

    await app.tapElement(app.byTestId('museum-tab-cartao'));
    await expect(app.byTestId('rack-card-export-btn')).toBeVisible();
  });

  test('T1-VLT-05: Free PNG Rack Card export (rack-card-export-btn) works for non-Pro users', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    await app.completeM1ViaUI('zen');
    await app.proceedToNextMission();
    await app.openMuseum('cartao');

    const exportBtn = app.byTestId('rack-card-export-btn');
    await expect(exportBtn).toBeEnabled();
    const { buffer, filename } = await app.exportRackCardPng();

    expect(filename.toLowerCase()).toMatch(/\.png$/);
    expect(buffer.length).toBeGreaterThan(1024);

    const decoded = decodePngBuffer(buffer);
    expect(decoded.width).toBeGreaterThanOrEqual(200);
    expect(decoded.height).toBeGreaterThanOrEqual(200);
    expect(countDistinctSampledColors(decoded, 8)).toBeGreaterThan(3);
  });
});
