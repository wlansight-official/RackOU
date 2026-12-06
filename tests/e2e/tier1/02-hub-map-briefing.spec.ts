import { test, expect } from '../helpers/mobileFixtures';
import { parseTimerSeconds } from '../helpers/appPage';
import type { MissionId } from '../helpers/appPage';

const ALL_MISSIONS: readonly MissionId[] = [
  'M1',
  'M2',
  'M3',
  'M4',
  'M5',
  'M6',
  'M7',
  'M8',
  'M9',
  'M10',
];

test.describe('Tier 1 — Area 2: 4-Tab Hub, Season Map & Briefing', () => {
  test('T1-HUB-01: Unified 4-Tab BottomNav switches cleanly across Missões, Rack, Cofre, and Museu', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();

    await app.switchHubTab('cofre');
    await expect(app.byTestId('vault-screen')).toBeVisible();
    await expect(app.byTestId('topbar')).toBeVisible();
    await expect(app.byTestId('topbar-settings-btn')).toBeVisible();
    await expect(app.byTestId('topbar-audio-btn')).toBeVisible();

    await app.switchHubTab('museu');
    await expect(app.byTestId('museum-screen')).toBeVisible();
    await expect(app.byTestId('vault-screen')).toBeHidden();

    await app.switchHubTab('missoes');
    await expect(app.byTestId('season-map')).toBeVisible();
    await expect(app.byTestId('museum-screen')).toBeHidden();

    await app.startMission('M1', 'zen');
    await expect(app.byTestId('rack-workspace')).toBeVisible();
    await app.switchHubTab('cofre');
    await expect(app.byTestId('vault-screen')).toBeVisible();
    await app.switchHubTab('rack');
    await expect(app.byTestId('rack-workspace')).toBeVisible();
  });

  test('T1-HUB-02: Season Map displays all 10 missions (M1–M10) across 5 Visual Eras with M1 unlocked', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.enterSeasonMap();

    const map = app.byTestId('season-map');
    for (const id of ALL_MISSIONS) {
      await expect(app.missionNode(id)).toBeAttached();
    }

    const mapText = await map.innerText();
    expect(mapText).toMatch(/Escritório|Office/i);
    expect(mapText).toMatch(/Empresa|Company|Startup|PME/i);
    expect(mapText).toMatch(/CPD|Data Center/i);
    expect(mapText).toMatch(/Cloud|Nuvem/i);
    expect(mapText).toMatch(/\bIA\b|\bAI\b|Fronteira/i);

    await expect(app.missionNode('M1')).toBeEnabled();
    const hud = await app.readHud();
    expect(hud.vaultValue).toBe(0);
  });

  test('T1-HUB-03: Selecting M1 opens Briefing with accurate M1 specs and 3 selectable pacing modes', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.openMissionBriefing('M1');

    const briefing = app.byTestId('briefing-screen');
    const text = await briefing.innerText();
    expect(text).toMatch(/6U/i);
    expect(text).toMatch(/25\s*°C/);
    expect(text).toMatch(/1[.,]800|1800/);
    expect(text).toMatch(/600/);

    await expect(app.byTestId('mode-card-zen')).toBeVisible();
    await expect(app.byTestId('mode-card-padrao')).toBeVisible();
    await expect(app.byTestId('mode-card-plantao')).toBeVisible();
    await expect(app.byTestId('mode-card-plantao')).toContainText(/\+50%|1[.,]5x/i);
    await expect(app.byTestId('briefing-start-btn')).toBeVisible();
  });

  test('T1-HUB-04: Starting M1 in Zen mode launches 6U Rack Workspace with untimed HUD', async ({
    app,
  }) => {
    await app.gotoTitle();
    await app.startMission('M1', 'zen');

    for (let u = 1; u <= 6; u++) {
      await expect(app.slotLocator('A', u)).toBeAttached();
    }
    await expect(app.slotLocator('A', 7)).toHaveCount(0);

    const hud = await app.readHud();
    expect(hud.budgetValue).toBe(1800);
    expect(hud.tempC).toBe(25);
    expect(hud.powerWatts).toBe(0);

    const timer = app.byTestId('hud-timer');
    if (await timer.isVisible()) {
      expect(await timer.innerText()).toMatch(/--|∞|ZEN|LIVRE|FREE/i);
    }
  });

  test('T1-HUB-05: Selecting Padrão vs Plantão configures active countdown timer in Plantão', async ({
    app,
    page,
  }) => {
    await app.gotoTitle();
    await app.openMissionBriefing('M1');

    await app.selectMode('padrao');
    await expect(app.byTestId('mode-card-padrao')).toBeVisible();

    await app.selectMode('plantao');
    await app.startBriefedMission();

    const timer = app.byTestId('hud-timer');
    await expect(timer).toBeVisible();
    const t1 = parseTimerSeconds(await timer.innerText());
    expect(t1).toBeGreaterThan(10);

    await page.waitForTimeout(2_100);
    const t2 = parseTimerSeconds(await timer.innerText());
    expect(t2).toBeLessThan(t1);
  });

  test('T1-HUB-06: Completing M1 unlocks M2 on Season Map and stamps M1 Grade & Golden Bolts', async ({
    app,
  }) => {
    test.setTimeout(60_000);
    await app.gotoTitle();
    const audit = await app.completeM1ViaUI('zen');
    expect(audit.bolts).toBe(5);
    expect(audit.grade).toContain('S');

    await app.proceedToNextMission();
    await app.enterSeasonMap();

    const m1Text = await app.missionNode('M1').innerText();
    expect(m1Text).toMatch(/\bS\b/);
    expect(m1Text).toMatch(/5\s*\/\s*5|5/);

    const hud = await app.readHud();
    expect(hud.vaultValue).toBeGreaterThanOrEqual(900);

    await app.openMissionBriefing('M2');
    const m2Briefing = await app.byTestId('briefing-screen').innerText();
    expect(m2Briefing).toMatch(/12U/i);
    expect(m2Briefing).toMatch(/4[.,]000|4000/);
  });
});
