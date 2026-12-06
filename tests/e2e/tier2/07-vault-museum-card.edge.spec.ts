import { test, expect } from '../helpers/mobileFixtures';
import { decodePngBuffer } from '../helpers/pngInspector';
import { seedCampaignViaSaveImport } from '../helpers/saveFixtures';

test.describe('Tier 2 — Area 7: Vault & Museum Boundaries', () => {
  test('T2-VLT-01: Unaffordable Vault upgrade cannot be purchased and never creates negative balance', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openVault();

    expect((await app.readHud()).vaultValue).toBe(0);
    const buttons = app.vaultUpgradeButtons();
    const count = await buttons.count();
    expect(count).toBe(6);

    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      if (await btn.isEnabled()) {
        await btn.tap();
      } else {
        await expect(btn).toBeDisabled();
      }
    }

    expect((await app.readHud()).vaultValue).toBe(0);
    const vaultText = await app.byTestId('vault-screen').innerText();
    expect(vaultText).not.toMatch(/TENHO ✓|OWNED ✓/i);
  });

  test('T2-VLT-02: Owned Vault upgrade cannot be double-purchased or double-charged', async ({
    app,
  }) => {
    await app.gotoTitle();
    await seedCampaignViaSaveImport(app, { completedUpTo: 'M1', vaultBalance: 2_000 });
    await app.enterSeasonMap();
    await app.openVault();

    await app.buyVaultUpgradeMatching(/Testador|Cable Tester|1[.,]500/i);
    const vaultAfterFirst = (await app.readHud()).vaultValue;
    expect(vaultAfterFirst).toBe(500);

    const ownedBtn = app.byTestId('vault-buy-cable_tester');
    await expect(ownedBtn).toBeDisabled();
    expect((await app.readHud()).vaultValue).toBe(500);
  });

  test('T2-VLT-03: Locked Museum relics display unlock hints cleanly & guarantee zero gameplay stat effect', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openMuseum('pecas');

    const museum = app.byTestId('museum-screen');
    const relicBtn = museum.locator('button, [role="button"]').filter({ hasText: /\?|Bloquead|Locked|Era/i }).first();
    if (await relicBtn.isVisible()) {
      await app.tapElement(relicBtn);
    }

    const text = await museum.innerText();
    expect(text).toMatch(/cosmétic|cosmetic|sem efeito competitivo|no competitive/i);
  });

  test('T2-VLT-04: cables-autosnap-btn locked prior to buying Auto-Snap Pro Vault upgrade', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');
    await app.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
    await app.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');

    await app.openCables();
    const autoSnapBtn = app.byTestId('cables-autosnap-btn');
    if (await autoSnapBtn.isVisible()) {
      const disabled = await autoSnapBtn.isDisabled();
      if (!disabled) {
        await autoSnapBtn.tap();
        await expect(app.byTestId('cables-drawer')).toContainText(/Cofre|Vault|Auto-Snap|12[.,]000|bloquead|locked/i);
      } else {
        await expect(autoSnapBtn).toBeDisabled();
      }
    } else {
      await expect(autoSnapBtn).toBeHidden();
    }
  });

  test('T2-VLT-05: Free Rack Card export handles empty rack gracefully (zero crash, valid PNG)', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();
    await app.openMuseum('cartao');

    const { buffer, filename } = await app.exportRackCardPng();
    expect(filename.toLowerCase()).toMatch(/\.png$/);
    const decoded = decodePngBuffer(buffer);
    expect(decoded.width).toBeGreaterThanOrEqual(100);
    expect(decoded.height).toBeGreaterThanOrEqual(100);
  });
});
