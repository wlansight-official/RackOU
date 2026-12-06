import { ACHIEVEMENTS, MUSEUM_RELICS } from '../data/museum';
import { MISSIONS } from '../data/missions';
import type {
  AuditResult,
  Locale,
  MissionId,
  MissionRecord,
  PlayMode,
  SaveData,
  VaultUpgradeId,
} from '../data/types';

export const SAVE_STORAGE_KEY = 'rackou_save_v1';

const ALL_MISSION_IDS: readonly MissionId[] = [
  'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10',
];

function emptyMissionRecord(): MissionRecord {
  return {
    completed: false,
    bestBolts: 0,
    bestGrade: null,
    bestMode: null,
    bestVaultPayout: 0,
    claimedBasePayout: false,
    claimedDoubledAd: false,
  };
}

export function createDefaultSave(locale: Locale = 'pt-BR'): SaveData {
  const missions = {} as Record<MissionId, MissionRecord>;
  for (const id of ALL_MISSION_IDS) {
    missions[id] = emptyMissionRecord();
  }

  const achievements: SaveData['achievements'] = {};
  for (const ach of ACHIEVEMENTS) {
    achievements[ach.id] = { progress: 0, unlocked: false };
  }

  return {
    schemaVersion: 1,
    locale,
    audio: { musicEnabled: true, sfxEnabled: true },
    visualFilter: 'none',
    selectedCableTheme: 'standard',
    vaultBalance: 0,
    vaultUpgrades: {
      cable_tester: 0,
      thermal_camera: 0,
      velcro_premium: 0,
      cloud_cert: 0,
      auto_snap_pro: 0,
      office_decor: 0,
    },
    missions,
    unlockedRelics: [],
    achievements,
    streak: {
      currentDays: 0,
      lastCompletedDate: null,
      weekendPassUsedThisWeek: false,
      weekHistory: ['future', 'future', 'future', 'future', 'future', 'future', 'future'],
    },
    entitlements: {
      sysadminPro: false,
      cablesNeon: false,
      themeRetro: false,
    },
    stats: {
      consecutiveGradeS: 0,
      totalReboots: 0,
      totalHotSwaps: 0,
      zeroDowntimeEra4: false,
      liquidNoLeakCleared: false,
      dailyBonusLastClaimed: null,
    },
  };
}

export function isMissionUnlocked(save: SaveData, missionId: MissionId): boolean {
  if (missionId === 'M1') return true;
  const idx = ALL_MISSION_IDS.indexOf(missionId);
  if (idx <= 0) return true;
  const prevId = ALL_MISSION_IDS[idx - 1]!;
  return Boolean(save.missions[prevId]?.completed);
}

export function isSandboxUnlocked(save: SaveData): boolean {
  return save.entitlements.sysadminPro || Boolean(save.missions.M10?.completed);
}

export function getTotalBolts(save: SaveData): number {
  return ALL_MISSION_IDS.reduce((sum, id) => sum + (save.missions[id]?.bestBolts ?? 0), 0);
}

export function getCompletedMissionCount(save: SaveData): number {
  return ALL_MISSION_IDS.filter((id) => save.missions[id]?.completed).length;
}

export function normalizeSave(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (obj.locale === 'en-US' || obj.locale === 'pt-BR') {
    base.locale = obj.locale;
  }
  if (typeof obj.vaultBalance === 'number' && Number.isFinite(obj.vaultBalance) && obj.vaultBalance >= 0) {
    base.vaultBalance = Math.round(obj.vaultBalance);
  }
  if (obj.visualFilter === 'none' || obj.visualFilter === 'crt' || obj.visualFilter === 'amber') {
    base.visualFilter = obj.visualFilter;
  }
  if (obj.selectedCableTheme === 'standard' || obj.selectedCableTheme === 'neon' || obj.selectedCableTheme === 'retro') {
    base.selectedCableTheme = obj.selectedCableTheme;
  }

  if (obj.audio && typeof obj.audio === 'object') {
    const a = obj.audio as Record<string, unknown>;
    if (typeof a.musicEnabled === 'boolean') base.audio.musicEnabled = a.musicEnabled;
    if (typeof a.sfxEnabled === 'boolean') base.audio.sfxEnabled = a.sfxEnabled;
  }

  if (obj.entitlements && typeof obj.entitlements === 'object') {
    const e = obj.entitlements as Record<string, unknown>;
    if (typeof e.sysadminPro === 'boolean') base.entitlements.sysadminPro = e.sysadminPro;
    if (typeof e.cablesNeon === 'boolean') base.entitlements.cablesNeon = e.cablesNeon;
    if (typeof e.themeRetro === 'boolean') base.entitlements.themeRetro = e.themeRetro;
  }

  if (obj.vaultUpgrades && typeof obj.vaultUpgrades === 'object') {
    const vu = obj.vaultUpgrades as Record<string, unknown>;
    for (const key of Object.keys(base.vaultUpgrades) as VaultUpgradeId[]) {
      if (typeof vu[key] === 'number' && Number.isFinite(vu[key])) {
        base.vaultUpgrades[key] = Math.max(0, Math.round(vu[key] as number));
      }
    }
  }

  if (obj.missions && typeof obj.missions === 'object') {
    const ms = obj.missions as Record<string, unknown>;
    for (const id of ALL_MISSION_IDS) {
      const m = ms[id];
      if (m && typeof m === 'object') {
        const rec = m as Record<string, unknown>;
        const bolts = typeof rec.bestBolts === 'number' ? rec.bestBolts : typeof rec.bolts === 'number' ? rec.bolts : 0;
        const grade = rec.bestGrade ?? rec.grade ?? null;
        base.missions[id] = {
          completed: Boolean(rec.completed),
          bestBolts: Math.max(0, Math.min(5, Math.round(bolts))),
          bestGrade: grade === 'S' || grade === 'A' || grade === 'B' || grade === 'C' ? grade : null,
          bestMode: rec.bestMode === 'zen' || rec.bestMode === 'padrao' || rec.bestMode === 'plantao' ? rec.bestMode : null,
          bestVaultPayout:
            typeof rec.bestVaultPayout === 'number'
              ? Math.max(0, Math.round(rec.bestVaultPayout))
              : typeof rec.payoutClaimed === 'number'
                ? Math.max(0, Math.round(rec.payoutClaimed))
                : 0,
          claimedBasePayout: Boolean(rec.claimedBasePayout ?? rec.completed),
          claimedDoubledAd: Boolean(rec.claimedDoubledAd),
        };
      }
    }
  }

  if (Array.isArray(obj.unlockedRelics)) {
    const validRelicIds = new Set(MUSEUM_RELICS.map((r) => r.id));
    base.unlockedRelics = [...new Set(obj.unlockedRelics.filter((x): x is string => typeof x === 'string' && validRelicIds.has(x)))];
  }

  if (obj.achievements && typeof obj.achievements === 'object') {
    const achs = obj.achievements as Record<string, unknown>;
    for (const ach of ACHIEVEMENTS) {
      const entry = achs[ach.id];
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        base.achievements[ach.id] = {
          progress: typeof rec.progress === 'number' ? Math.max(0, Math.round(rec.progress)) : 0,
          unlocked: Boolean(rec.unlocked),
          unlockedAt: typeof rec.unlockedAt === 'string' ? rec.unlockedAt : undefined,
        };
      }
    }
  }

  if (obj.streak && typeof obj.streak === 'object') {
    const st = obj.streak as Record<string, unknown>;
    if (typeof st.currentDays === 'number') base.streak.currentDays = Math.max(0, Math.round(st.currentDays));
    if (typeof st.lastCompletedDate === 'string' || st.lastCompletedDate === null) {
      base.streak.lastCompletedDate = st.lastCompletedDate as string | null;
    }
    if (typeof st.weekendPassUsedThisWeek === 'boolean') {
      base.streak.weekendPassUsedThisWeek = st.weekendPassUsedThisWeek;
    }
    if (Array.isArray(st.weekHistory) && st.weekHistory.length === 7) {
      base.streak.weekHistory = st.weekHistory as SaveData['streak']['weekHistory'];
    }
  }

  if (obj.stats && typeof obj.stats === 'object') {
    const st = obj.stats as Record<string, unknown>;
    if (typeof st.consecutiveGradeS === 'number') base.stats.consecutiveGradeS = Math.max(0, st.consecutiveGradeS);
    if (typeof st.totalReboots === 'number') base.stats.totalReboots = Math.max(0, st.totalReboots);
    if (typeof st.totalHotSwaps === 'number') base.stats.totalHotSwaps = Math.max(0, st.totalHotSwaps);
    if (typeof st.zeroDowntimeEra4 === 'boolean') base.stats.zeroDowntimeEra4 = st.zeroDowntimeEra4;
    if (typeof st.liquidNoLeakCleared === 'boolean') base.stats.liquidNoLeakCleared = st.liquidNoLeakCleared;
    if (typeof st.dailyBonusLastClaimed === 'string' || st.dailyBonusLastClaimed === null) {
      base.stats.dailyBonusLastClaimed = st.dailyBonusLastClaimed as string | null;
    }
  }

  evaluateRelicsAndAchievements(base);
  return base;
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    return normalizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota errors in restricted webviews
  }
}

export function exportSaveAsJson(save: SaveData): string {
  return JSON.stringify(save, null, 2);
}

export function importSaveFromJson(jsonText: string): { ok: true; save: SaveData } | { ok: false; error: string } {
  if (typeof jsonText !== 'string' || jsonText.length > 512_000) {
    return { ok: false, error: 'file_too_large' };
  }
  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'invalid_root' };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.schemaVersion !== 1 && !('missions' in obj) && !('vaultBalance' in obj)) {
      return { ok: false, error: 'invalid_schema' };
    }
    const save = normalizeSave(obj);
    persistSave(save);
    return { ok: true, save };
  } catch {
    return { ok: false, error: 'parse_error' };
  }
}

export function updateStreakForToday(save: SaveData, todayIso = new Date().toISOString().slice(0, 10)): void {
  const prev = save.streak.lastCompletedDate;
  if (prev === todayIso) return;

  if (!prev) {
    save.streak.currentDays = 1;
  } else {
    const dPrev = new Date(`${prev}T00:00:00Z`).getTime();
    const dNow = new Date(`${todayIso}T00:00:00Z`).getTime();
    const diffDays = Math.round((dNow - dPrev) / 86_400_000);
    if (diffDays === 1) {
      save.streak.currentDays += 1;
    } else if (diffDays === 2 && !save.streak.weekendPassUsedThisWeek) {
      save.streak.weekendPassUsedThisWeek = true;
      save.streak.currentDays += 1;
    } else if (diffDays > 1) {
      save.streak.currentDays = 1;
      save.streak.weekendPassUsedThisWeek = false;
    }
  }

  save.streak.lastCompletedDate = todayIso;
  const dow = (new Date(`${todayIso}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  save.streak.weekHistory[dow] = 'done';
}

export function applyMissionCompletion(
  save: SaveData,
  missionId: MissionId,
  mode: PlayMode,
  audit: AuditResult,
): void {
  if (!audit.passed) return;
  const rec = save.missions[missionId];
  rec.completed = true;
  if (audit.finalBolts >= rec.bestBolts) {
    rec.bestBolts = audit.finalBolts;
    rec.bestGrade = audit.grade;
    rec.bestMode = mode;
  }
  save.vaultBalance += audit.vaultDelta;
  rec.claimedBasePayout = true;
  rec.bestVaultPayout = Math.max(rec.bestVaultPayout, audit.totalPayout);

  if (audit.finalBolts === 5) {
    save.stats.consecutiveGradeS += 1;
  } else {
    save.stats.consecutiveGradeS = 0;
  }

  if (missionId === 'M8') {
    save.stats.zeroDowntimeEra4 = true;
  }
  if (missionId === 'M9' || missionId === 'M10') {
    save.stats.liquidNoLeakCleared = true;
  }

  updateStreakForToday(save);
  evaluateRelicsAndAchievements(save);
  persistSave(save);
}

export function evaluateRelicsAndAchievements(save: SaveData): void {
  const totalBolts = getTotalBolts(save);
  const perfectCount = ALL_MISSION_IDS.filter((id) => (save.missions[id]?.bestBolts ?? 0) >= 5).length;
  const upgradesCount = Object.values(save.vaultUpgrades).filter((v) => v > 0).length;

  for (const relic of MUSEUM_RELICS) {
    if (save.unlockedRelics.includes(relic.id)) continue;
    const cond = relic.unlockCondition;
    let met = false;
    if (cond.type === 'complete_mission') {
      const r = save.missions[cond.missionId];
      met = Boolean(r?.completed) && (!cond.minBolts || (r?.bestBolts ?? 0) >= cond.minBolts);
    } else if (cond.type === 'total_bolts') {
      met = totalBolts >= cond.minTotal;
    } else if (cond.type === 'perfect_missions') {
      met = perfectCount >= cond.count;
    } else if (cond.type === 'vault_upgrades') {
      met = upgradesCount >= cond.count;
    } else if (cond.type === 'era_complete') {
      const eraMissions = MISSIONS.filter((m) => m.era === cond.era);
      met = eraMissions.every((m) => save.missions[m.id]?.completed);
    }
    if (met) save.unlockedRelics.push(relic.id);
  }

  const nowIso = new Date().toISOString();
  const unlock = (id: string, progress: number, target: number) => {
    const cur = save.achievements[id] ?? { progress: 0, unlocked: false };
    cur.progress = Math.max(cur.progress, Math.min(target, progress));
    if (cur.progress >= target && !cur.unlocked) {
      cur.unlocked = true;
      cur.unlockedAt = nowIso;
    }
    save.achievements[id] = cur;
  };

  const plantaoCount = ALL_MISSION_IDS.filter((id) => save.missions[id]?.bestMode === 'plantao').length;

  for (const ach of ACHIEVEMENTS) {
    if (ach.id === 'ach_friday_17h') {
      unlock(ach.id, save.stats.totalHotSwaps, ach.target);
    } else if (ach.id === 'ach_velcro_master') {
      unlock(ach.id, Math.max(perfectCount, save.stats.consecutiveGradeS), ach.target);
    } else if (ach.id === 'ach_zero_downtime') {
      const era4Done = Boolean(save.missions.M7?.completed && save.missions.M8?.completed);
      unlock(ach.id, save.stats.zeroDowntimeEra4 || era4Done ? 1 : 0, ach.target);
    } else if (ach.id === 'ach_water_electricity') {
      unlock(ach.id, save.stats.liquidNoLeakCleared ? 1 : 0, ach.target);
    } else if (ach.id === 'ach_first_rack') {
      unlock(ach.id, save.missions.M1?.completed ? 1 : 0, ach.target);
    } else if (ach.id === 'ach_oncall_hero') {
      unlock(ach.id, plantaoCount, ach.target);
    }
  }
}
