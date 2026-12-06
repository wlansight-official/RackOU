import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Resolve extensionless TypeScript & JSON imports natively in Node 22
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && context.parentURL) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const base = path.resolve(parentDir, specifier);
      for (const candidate of [
        `${base}.ts`,
        path.join(base, 'index.ts'),
        `${base}.json`,
        base,
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          if (candidate.endsWith('.json')) {
            return { url: pathToFileURL(candidate).href, format: 'json', shortCircuit: true };
          }
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

// Minimal localStorage polyfill for storage.ts tests
const memStorage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
    setItem: (k, v) => memStorage.set(k, String(v)),
    clear: () => memStorage.clear(),
  },
};

const { CATALOG, CATALOG_LIST } = await import('../src/data/catalog.ts');
const { MISSIONS, getMission } = await import('../src/data/missions.ts');
const { VAULT_UPGRADES } = await import('../src/data/vaultShop.ts');
const { MUSEUM_RELICS, ACHIEVEMENTS } = await import('../src/data/museum.ts');
const { PT_BR, EN_US, FORBIDDEN_EMOJI_REGEX } = await import('../src/data/i18n/index.ts');
const {
  evaluateSession,
  computeAuditResult,
  canPlaceUnit,
  canConnectPorts,
  boltsToGrade,
} = await import('../src/engine/simulation.ts');
const {
  createDefaultSave,
  applyMissionCompletion,
  exportSaveAsJson,
  importSaveFromJson,
  isSandboxUnlocked,
} = await import('../src/services/storage.ts');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('=== RackÓU Offline Engine & Data Verification ===');

test('Catalog has 24 parts & Missions has 10 missions & Vault has 6 upgrades & Museum has 15 relics', () => {
  assert.equal(CATALOG_LIST.length, 24);
  assert.equal(MISSIONS.length, 10);
  assert.equal(VAULT_UPGRADES.length, 6);
  assert.equal(MUSEUM_RELICS.length, 15);
  assert.equal(ACHIEVEMENTS.length, 6);
});

test('i18n PT-BR and EN-US have 100% key parity and ZERO emojis', () => {
  const ptKeys = Object.keys(PT_BR).sort();
  const enKeys = Object.keys(EN_US).sort();
  assert.deepEqual(ptKeys, enKeys);
  for (const k of ptKeys) {
    assert.equal(FORBIDDEN_EMOJI_REGEX.test(PT_BR[k]), false, `Emoji in PT_BR[${k}]`);
    assert.equal(FORBIDDEN_EMOJI_REGEX.test(EN_US[k]), false, `Emoji in EN_US[${k}]`);
  }
});

test('M1 complete build scores 5/5 Golden Bolts (Grade S) and credits Vault', () => {
  const save = createDefaultSave('pt-BR');
  const m1 = getMission('M1');
  const units = [
    { instanceId: 'u6', partId: 'MODEM_ISP', rackId: 'A', startU: 6, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'u5', partId: 'ROUTER_SOHO', rackId: 'A', startU: 5, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'u4', partId: 'SWITCH_1G', rackId: 'A', startU: 4, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'u3', partId: 'PATCH_1U', rackId: 'A', startU: 3, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'u2', partId: 'GUIDE_1U', rackId: 'A', startU: 2, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'u1', partId: 'PDU_1500', rackId: 'A', startU: 1, heightU: 1, screwed: true, clientOwned: false, frozen: false, line: 'A' },
  ];
  const cables = [
    { id: 'c1', side: 'front', kind: 'data', fromInstanceId: 'u6', fromPortId: 'lan1', toInstanceId: 'u5', toPortId: 'wan', routedThroughGuideId: 'u2' },
    { id: 'c2', side: 'front', kind: 'data', fromInstanceId: 'u5', fromPortId: 'lan1', toInstanceId: 'u4', toPortId: 'up1', routedThroughGuideId: 'u2' },
    { id: 'c3', side: 'front', kind: 'data', fromInstanceId: 'u4', fromPortId: 'p1', toInstanceId: 'u3', toPortId: 'p1', routedThroughGuideId: 'u2' },
    { id: 'p1', side: 'back', kind: 'power', fromInstanceId: 'u1', fromPortId: 't1', toInstanceId: 'u6', toPortId: 'psuA' },
    { id: 'p2', side: 'back', kind: 'power', fromInstanceId: 'u1', fromPortId: 't2', toInstanceId: 'u5', toPortId: 'psuA' },
    { id: 'p3', side: 'back', kind: 'power', fromInstanceId: 'u1', fromPortId: 't3', toInstanceId: 'u4', toPortId: 'psuA' },
  ];
  const session = {
    mission: m1, mode: 'padrao', isSandbox: false, units, cables,
    freeHintsUsed: 0, adHintsUsed: 0, selectedRackId: 'A', testingActive: false,
    stressExtraHeatC: 0, stressExtraWatts: 0, phaseATrippedRack: null, blackoutActive: false,
  };
  const snap = evaluateSession(session, save);
  assert.equal(snap.operationalOk, true, JSON.stringify(snap.issues));
  assert.equal(snap.pwrState, 'PRONTO');
  assert.equal(snap.maxTempC, 34);
  const audit = computeAuditResult(session, save, snap);
  assert.equal(audit.finalBolts, 5);
  assert.equal(audit.grade, 'S');
  applyMissionCompletion(save, 'M1', 'padrao', audit);
  assert.ok(save.vaultBalance > 0);
  assert.ok(save.unlockedRelics.includes('relic_blue_router_2003'));
});

test('Educational network error: Modem directly to Switch triggers FALHA', () => {
  const save = createDefaultSave('pt-BR');
  const m1 = getMission('M1');
  const session = {
    mission: m1, mode: 'padrao', isSandbox: false,
    units: [
      { instanceId: 'm', partId: 'MODEM_ISP', rackId: 'A', startU: 6, heightU: 1, screwed: true, clientOwned: false, frozen: false },
      { instanceId: 's', partId: 'SWITCH_1G', rackId: 'A', startU: 5, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    ],
    cables: [
      { id: 'bad', side: 'front', kind: 'data', fromInstanceId: 'm', fromPortId: 'lan1', toInstanceId: 's', toPortId: 'up1' },
    ],
    freeHintsUsed: 0, adHintsUsed: 0, selectedRackId: 'A', testingActive: false,
    stressExtraHeatC: 0, stressExtraWatts: 0, phaseATrippedRack: null, blackoutActive: false,
  };
  const snap = evaluateSession(session, save);
  assert.equal(snap.operationalOk, false);
  assert.equal(snap.pwrState, 'FALHA');
  assert.ok(snap.issues.some((i) => i.code === 'MODEM_DIRECT_SWITCH'));
});

test('M4 Rescue mission starts with frozen router & tangled cables', () => {
  const save = createDefaultSave('pt-BR');
  const m4 = getMission('M4');
  const session = {
    mission: m4, mode: 'padrao', isSandbox: false,
    units: m4.initialUnits.map((u) => ({ ...u })),
    cables: m4.initialCables.map((c) => ({ ...c })),
    freeHintsUsed: 0, adHintsUsed: 0, selectedRackId: 'A', testingActive: false,
    stressExtraHeatC: 0, stressExtraWatts: 0, phaseATrippedRack: null, blackoutActive: false,
  };
  const snap = evaluateSession(session, save);
  assert.equal(snap.frozenUnits.length, 1);
  assert.equal(snap.pwrState, 'FALHA');
  assert.ok(snap.issues.some((i) => i.code === 'DEVICE_FROZEN'));
});

test('M10 Dual-Rack 26U AI Cluster with Liquid Cooling & A+B passes 5/5 (Grade S)', () => {
  const save = createDefaultSave('en-US');
  const m10 = getMission('M10');
  const units = [];
  const cables = [];
  for (const r of ['A', 'B']) {
    units.push(
      { instanceId: `${r}_cdu`, partId: 'CDU_LIQ_3U', rackId: r, startU: 1, heightU: 3, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_g1`, partId: 'GPU_NODE_4U', rackId: r, startU: 4, heightU: 4, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_g2`, partId: 'GPU_NODE_4U', rackId: r, startU: 8, heightU: 4, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_g3`, partId: 'GPU_NODE_4U', rackId: r, startU: 12, heightU: 4, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_nv`, partId: 'NVME_2U', rackId: r, startU: 16, heightU: 2, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_pa`, partId: 'PDU_AI_12K', rackId: r, startU: 18, heightU: 2, screwed: true, clientOwned: false, frozen: false, line: 'A' },
      { instanceId: `${r}_pb`, partId: 'PDU_AI_12K', rackId: r, startU: 20, heightU: 2, screwed: true, clientOwned: false, frozen: false, line: 'B' },
      { instanceId: `${r}_ac`, partId: 'AC_INROW_2U', rackId: r, startU: 22, heightU: 2, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_gd`, partId: 'GUIDE_1U', rackId: r, startU: 24, heightU: 1, screwed: true, clientOwned: false, frozen: false },
      { instanceId: `${r}_sw`, partId: 'SWITCH_IB400', rackId: r, startU: 25, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    );
    // Data + Power A+B + Liquid hoses
    const nodes = ['g1', 'g2', 'g3', 'nv'];
    nodes.forEach((n, idx) => {
      cables.push({
        id: `${r}_d_${n}`, side: 'front', kind: 'data',
        fromInstanceId: `${r}_${n}`, fromPortId: CATALOG[n === 'nv' ? 'NVME_2U' : 'GPU_NODE_4U'].ports[0].id,
        toInstanceId: `${r}_sw`, toPortId: `ib${idx + 1}`, routedThroughGuideId: `${r}_gd`,
      });
    });
    ['g1', 'g2', 'g3', 'nv', 'sw'].forEach((n, idx) => {
      cables.push(
        { id: `${r}_pa_${n}`, side: 'back', kind: 'power', fromInstanceId: `${r}_pa`, fromPortId: `t${idx + 1}`, toInstanceId: `${r}_${n}`, toPortId: 'psuA' },
        { id: `${r}_pb_${n}`, side: 'back', kind: 'power', fromInstanceId: `${r}_pb`, fromPortId: `t${idx + 1}`, toInstanceId: `${r}_${n}`, toPortId: 'psuB' },
      );
    });
    cables.push(
      { id: `${r}_pa_cdu`, side: 'back', kind: 'power', fromInstanceId: `${r}_pa`, fromPortId: 't6', toInstanceId: `${r}_cdu`, toPortId: 'psuA' },
      { id: `${r}_pb_cdu`, side: 'back', kind: 'power', fromInstanceId: `${r}_pb`, fromPortId: 't6', toInstanceId: `${r}_cdu`, toPortId: 'psuB' },
      { id: `${r}_pb_ac`, side: 'back', kind: 'power', fromInstanceId: `${r}_pb`, fromPortId: 't7', toInstanceId: `${r}_ac`, toPortId: 'psuA' },
      { id: `${r}_liq1`, side: 'back', kind: 'liquid', fromInstanceId: `${r}_cdu`, fromPortId: 'liq1', toInstanceId: `${r}_g1`, toPortId: 'liqIn' },
      { id: `${r}_liq2`, side: 'back', kind: 'liquid', fromInstanceId: `${r}_cdu`, fromPortId: 'liq2', toInstanceId: `${r}_g2`, toPortId: 'liqIn' },
      { id: `${r}_liq3`, side: 'back', kind: 'liquid', fromInstanceId: `${r}_cdu`, fromPortId: 'liq3', toInstanceId: `${r}_g3`, toPortId: 'liqIn' },
    );
  }
  // 2x 400G IB inter-rack links (ir1, ir2)
  cables.push(
    { id: 'ib_x1', side: 'front', kind: 'data', fromInstanceId: 'A_sw', fromPortId: 'ir1', toInstanceId: 'B_sw', toPortId: 'ir1' },
    { id: 'ib_x2', side: 'front', kind: 'data', fromInstanceId: 'A_sw', fromPortId: 'ir2', toInstanceId: 'B_sw', toPortId: 'ir2' },
  );

  const session = {
    mission: m10, mode: 'padrao', isSandbox: false, units, cables,
    freeHintsUsed: 0, adHintsUsed: 0, selectedRackId: 'A', testingActive: true,
    stressExtraHeatC: 0, stressExtraWatts: 0, phaseATrippedRack: 'B', blackoutActive: false,
  };
  const snap = evaluateSession(session, save);
  assert.equal(snap.operationalOk, true, JSON.stringify(snap.issues));
  assert.ok(snap.maxTempC <= 50, `Expected <= 50C, got ${snap.maxTempC}C`);
  assert.equal(snap.weightViolations.length, 0);
  const audit = computeAuditResult(session, save, snap);
  assert.equal(audit.finalBolts, 5);
  assert.equal(audit.grade, 'S');
  applyMissionCompletion(save, 'M10', 'padrao', audit);
  assert.equal(isSandboxUnlocked(save), true);
});

test('Free hints penalize bolts; Ad hints do not; SysAdmin Pro does not inflate budget savings', () => {
  const save = createDefaultSave('pt-BR');
  save.entitlements.sysadminPro = true;
  const m1 = getMission('M1');
  const session = {
    mission: m1, mode: 'zen', isSandbox: false,
    units: [
      { instanceId: 'u1', partId: 'PDU_1500', rackId: 'A', startU: 1, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    ],
    cables: [],
    freeHintsUsed: 2, adHintsUsed: 3, selectedRackId: 'A', testingActive: false,
    stressExtraHeatC: 0, stressExtraWatts: 0, phaseATrippedRack: null, blackoutActive: false,
  };
  const snap = evaluateSession(session, save);
  assert.equal(snap.effectiveBudget, Math.round(m1.budget * 1.2));
  const audit = computeAuditResult(session, save, { ...snap, operationalOk: true, maxTempC: 35, frontCrossings: 0, hasGuideOnAllRacks: true, weightViolations: [] });
  assert.equal(audit.budgetSaved, m1.budget - 250); // Based on base budget, NOT Pro +20%
  assert.equal(audit.hintPenalty, 1);
  assert.equal(audit.finalBolts, 3);
  assert.equal(boltsToGrade(audit.finalBolts), 'B');
});

test('JSON Save Export / Import round-trip preserves balance, locale & entitlements', () => {
  const save = createDefaultSave('en-US');
  save.vaultBalance = 4200;
  save.entitlements.sysadminPro = true;
  const exported = exportSaveAsJson(save);
  const res = importSaveFromJson(exported);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.save.vaultBalance, 4200);
    assert.equal(res.save.locale, 'en-US');
    assert.equal(res.save.entitlements.sysadminPro, true);
  }
});

test('canPlaceUnit and canConnectPorts enforce bounds, overlaps & port compatibility', () => {
  const rack = { id: 'A', label: 'A', heightU: 6, ambientC: 25 };
  assert.equal(canPlaceUnit([], rack, 'NAS_2U', 6).ok, false);
  assert.equal(canPlaceUnit([], rack, 'NAS_2U', 5).ok, true);
  const units = [
    { instanceId: 'a', partId: 'MODEM_ISP', rackId: 'A', startU: 6, heightU: 1, screwed: true, clientOwned: false, frozen: false },
    { instanceId: 'b', partId: 'PDU_1500', rackId: 'A', startU: 1, heightU: 1, screwed: true, clientOwned: false, frozen: false },
  ];
  assert.equal(canConnectPorts(units, [], 'a', 'lan1', 'b', 't1').ok, false);
  assert.equal(canConnectPorts(units, [], 'a', 'psuA', 'b', 't1').ok, true);
});

console.log(`\nALL ${passed} ENGINE & DATA TESTS PASSED!`);
