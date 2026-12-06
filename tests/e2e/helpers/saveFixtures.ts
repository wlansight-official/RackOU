import type { AppPage, MissionId } from './appPage';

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
] as const;

export interface SaveSeedOptions {
  completedUpTo?: MissionId;
  vaultBalance?: number;
  language?: 'pt-BR' | 'en-US';
  sysadminPro?: boolean;
  cablesNeon?: boolean;
  themeRetro?: boolean;
}

type JsonObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function missionsThrough(target: MissionId): MissionId[] {
  const idx = ALL_MISSIONS.indexOf(target);
  return idx >= 0 ? [...ALL_MISSIONS.slice(0, idx + 1)] : [];
}

function nextMissionAfter(target: MissionId): MissionId {
  const idx = ALL_MISSIONS.indexOf(target);
  if (idx < 0 || idx >= ALL_MISSIONS.length - 1) return 'M10';
  return ALL_MISSIONS[idx + 1] ?? 'M10';
}

function patchObjectTree(node: JsonObject, options: SaveSeedOptions): void {
  const completed = options.completedUpTo ? missionsThrough(options.completedUpTo) : null;
  const highestUnlocked = options.completedUpTo ? nextMissionAfter(options.completedUpTo) : null;

  for (const key of Object.keys(node)) {
    const val = node[key];

    if (options.vaultBalance !== undefined) {
      if (
        typeof val === 'number' &&
        /^(vault|vaultBalance|companyVault|cofre|balance)$/i.test(key)
      ) {
        node[key] = options.vaultBalance;
      }
    }

    if (options.language !== undefined) {
      if (typeof val === 'string' && /^(lang|language|locale)$/i.test(key)) {
        node[key] = options.language;
      }
    }

    if (completed !== null && highestUnlocked !== null) {
      if (Array.isArray(val) && /completed.*missions?/i.test(key)) {
        node[key] = [...completed];
      } else if (Array.isArray(val) && /unlocked.*missions?/i.test(key)) {
        const unlocked = Array.from(new Set<MissionId>([...completed, highestUnlocked]));
        node[key] = unlocked;
      } else if (isPlainObject(val) && /^(missions|missionResults|missionProgress|progress|campaign)$/i.test(key)) {
        const hasMissionKeys = Object.keys(val).some((k) => /^M\d+$/.test(k));
        if (hasMissionKeys || Object.keys(val).length === 0) {
          for (const mId of completed) {
            val[mId] = {
              completed: true,
              unlocked: true,
              bolts: 5,
              bestBolts: 5,
              grade: 'S',
              bestGrade: 'S',
              payoutClaimed: 1170,
            };
          }
          if (!completed.includes(highestUnlocked)) {
            val[highestUnlocked] = {
              completed: false,
              unlocked: true,
              bolts: 0,
              bestBolts: 0,
            };
          }
        }
      } else if (typeof val === 'string' && /^(currentMission|unlockedMission|highestUnlockedMission)$/i.test(key)) {
        node[key] = highestUnlocked;
      } else if (typeof val === 'number' && /^(unlockedMissionIndex|highestMissionIndex)$/i.test(key)) {
        node[key] = ALL_MISSIONS.indexOf(highestUnlocked);
      } else if (typeof val === 'boolean' && /^sandboxUnlocked$/i.test(key) && completed.includes('M10')) {
        node[key] = true;
      }
    }

    if (isPlainObject(val) && /^(entitlements|iap|purchases)$/i.test(key)) {
      if (options.sysadminPro !== undefined && 'sysadminPro' in val) {
        val.sysadminPro = options.sysadminPro;
      }
      if (options.cablesNeon !== undefined && 'cablesNeon' in val) {
        val.cablesNeon = options.cablesNeon;
      }
      if (options.themeRetro !== undefined && 'themeRetro' in val) {
        val.themeRetro = options.themeRetro;
      }
    }

    if (isPlainObject(val)) {
      patchObjectTree(val, options);
    }
  }
}

export function patchExportedSaveJson(exportedJson: string, options: SaveSeedOptions): string {
  const parsed: unknown = JSON.parse(exportedJson);
  if (!isPlainObject(parsed)) {
    throw new Error('Exported save JSON must be a JSON object');
  }

  patchObjectTree(parsed, options);

  // Ensure standard top-level fields exist if the schema stores nested/sparse maps
  const targetRoot = isPlainObject(parsed.data)
    ? parsed.data
    : isPlainObject(parsed.state)
      ? parsed.state
      : parsed;

  if (options.completedUpTo) {
    const completed = missionsThrough(options.completedUpTo);
    const highest = nextMissionAfter(options.completedUpTo);
    if (isPlainObject(targetRoot.missionResults)) {
      for (const mId of completed) {
        targetRoot.missionResults[mId] = {
          completed: true,
          bolts: 5,
          grade: 'S',
          bestPayout: 1170,
        };
      }
    }
    if (Array.isArray(targetRoot.unlockedMissions)) {
      targetRoot.unlockedMissions = Array.from(new Set<MissionId>([...completed, highest]));
    }
  }

  return JSON.stringify(parsed, null, 2);
}

export async function seedCampaignViaSaveImport(
  app: AppPage,
  options: SaveSeedOptions,
): Promise<string> {
  if (
    !(await app.byTestId('title-screen').isVisible()) &&
    !(await app.byTestId('topbar').isVisible())
  ) {
    await app.gotoTitle();
  }

  const rawExport = await app.exportSaveJson();
  const patched = patchExportedSaveJson(rawExport, options);
  await app.importSaveJson(patched, 'rackou-seeded-save.json');
  await app.page.reload({ waitUntil: 'domcontentloaded' });
  await app.skipSplashIfVisible();
  return patched;
}

export function buildTamperedSaveJson(baseExportedJson: string): string {
  const parsed: unknown = JSON.parse(baseExportedJson);
  if (!isPlainObject(parsed)) {
    return '{"vault":-999999,"__proto__":{"polluted":true}}';
  }
  const mutated: JsonObject = { ...parsed };
  if ('vault' in mutated) {
    mutated.vault = -999999;
  }
  if ('vaultBalance' in mutated) {
    mutated.vaultBalance = -999999;
  }
  if (isPlainObject(mutated.data)) {
    mutated.data = { ...mutated.data, vault: -999999, vaultBalance: -999999 };
  }
  const serialized = JSON.stringify(mutated);
  return serialized.replace(/\}$/, ',"__proto__":{"polluted":true}}');
}
