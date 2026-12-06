import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { APP_CONFIG, getFormattedVersion } from '../config/appConfig';
import { CATALOG, CATALOG_LIST, getPart } from '../data/catalog';
import { formatMoney, t, type I18nKey } from '../data/i18n';
import { MISSIONS, getMission } from '../data/missions';
import { ACHIEVEMENTS, MUSEUM_RELICS } from '../data/museum';
import type {
  AuditResult,
  CableLink,
  HubTab,
  Locale,
  MissionId,
  MissionSpec,
  PartId,
  PlayMode,
  PortSide,
  RackId,
  RackLayer,
  RackUnitInstance,
  SaveData,
  ScreenRoute,
  ShopFilter,
  VaultUpgradeId,
  VisualFilter,
} from '../data/types';
import { VAULT_UPGRADES, getNextVaultUpgradePrice } from '../data/vaultShop';
import {
  canConnectPorts,
  canPlaceUnit,
  computeAuditResult,
  computeSmartHint,
  evaluateSession,
  getEffectivePartPrice,
  getPortSpec,
  getUnitCableCount,
  type EvaluationSnapshot,
  type RackSessionState,
} from '../engine/simulation';
import { audioService } from '../services/audio';
import { monetizationService, type SkuId } from '../services/monetization';
import { downloadRackCardPng, renderRackCardToCanvas, type RackCardPayload } from '../services/rackCard';
import {
  applyMissionCompletion,
  createDefaultSave,
  evaluateRelicsAndAchievements,
  exportSaveAsJson,
  getCompletedMissionCount,
  getTotalBolts,
  importSaveFromJson,
  isMissionUnlocked,
  isSandboxUnlocked,
  loadSave,
  persistSave,
} from '../services/storage';
import { officeDecorSceneSvg, partThumbnailSvg, powerButtonIcon, pxIcon } from './icons';

interface AppUiState {
  route: ScreenRoute;
  hubTab: HubTab;
  splashStep: number;
  briefingMissionId: MissionId;
  selectedMode: PlayMode;
  rackLayer: RackLayer;
  irHeatmapOn: boolean;
  shopOpen: boolean;
  shopFilter: ShopFilter;
  targetSlot: { rackId: RackId; startU: number } | null;
  pendingPartId: PartId | null;
  cablesOpen: boolean;
  inspectedInstanceId: string | null;
  selectedPort: { instanceId: string; portId: string; side: PortSide } | null;
  diagnosticText: string | null;
  diagnosticSeverity: 'error' | 'warning' | 'info';
  stressOverlayOpen: boolean;
  stressProgressPct: number;
  stressLog: string;
  stressCrisisActive: 'none' | 'hotswap' | 'pressure_valve';
  stressValveTaps: number;
  stressFailedMsg: string | null;
  auditOpen: boolean;
  auditResult: AuditResult | null;
  auditVisibleCriteria: number;
  auditLitBolts: number;
  auditRevealDone: boolean;
  museumTab: 'pecas' | 'conquistas' | 'cartao';
  sandboxHeightU: number;
  sandboxDualRack: boolean;
  settingsOpen: boolean;
  resetConfirmOpen: boolean;
  legalDoc: null | 'tos' | 'privacy';
  toastMessage: string | null;
  rebootingInstanceIds: Set<string>;
  bootingInstanceIds: Set<string>;
  seenHintKeys: Set<string>;
  lastTestFailed: boolean;
  adInFlight: boolean;
  plantaoSecondsLeft: number;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createSandboxMission(heightU: number, dualRack: boolean): MissionSpec {
  const base = getMission('M10');
  return {
    ...base,
    id: 'M10',
    era: 5,
    tier: 'especialista',
    racks: dualRack
      ? [
          { id: 'A', label: `SANDBOX A (${heightU}U)`, heightU, ambientC: 22 },
          { id: 'B', label: `SANDBOX B (${heightU}U)`, heightU, ambientC: 22 },
        ]
      : [{ id: 'A', label: `SANDBOX A (${heightU}U)`, heightU, ambientC: 22 }],
    budget: 9_999_999,
    allowedParts: CATALOG_LIST.map((p) => p.id),
    initialUnits: [],
    initialCables: [],
  };
}

function createMissionSession(mission: MissionSpec, mode: PlayMode, isSandbox = false): RackSessionState {
  return {
    mission,
    mode,
    isSandbox,
    units: mission.initialUnits.map((u) => ({ ...u })),
    cables: mission.initialCables.map((c) => ({ ...c })),
    freeHintsUsed: 0,
    adHintsUsed: 0,
    selectedRackId: 'A',
    testingActive: false,
    stressExtraHeatC: 0,
    stressExtraWatts: 0,
    phaseATrippedRack: null,
    blackoutActive: false,
  };
}

export class RackouApp {
  private root: HTMLElement;
  private save: SaveData;
  private session: RackSessionState;
  private ui: AppUiState;
  private splashTimers: number[] = [];
  private plantaoInterval: number | null = null;
  private stressTimer: number | null = null;
  private toastTimer: number | null = null;
  private auditTimers: number[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
    this.save = loadSave();
    audioService.syncSettings(this.save.audio);
    this.session = createMissionSession(getMission('M1'), 'padrao', false);
    this.ui = {
      route: 'splash',
      hubTab: 'missoes',
      splashStep: 1,
      briefingMissionId: 'M1',
      selectedMode: 'padrao',
      rackLayer: 'rede',
      irHeatmapOn: false,
      shopOpen: false,
      shopFilter: 'all',
      targetSlot: null,
      pendingPartId: null,
      cablesOpen: false,
      inspectedInstanceId: null,
      selectedPort: null,
      diagnosticText: null,
      diagnosticSeverity: 'info',
      stressOverlayOpen: false,
      stressProgressPct: 0,
      stressLog: '',
      stressCrisisActive: 'none',
      stressValveTaps: 0,
      stressFailedMsg: null,
      auditOpen: false,
      auditResult: null,
      auditVisibleCriteria: 0,
      auditLitBolts: 0,
      auditRevealDone: false,
      museumTab: 'pecas',
      sandboxHeightU: 12,
      sandboxDualRack: false,
      settingsOpen: false,
      resetConfirmOpen: false,
      legalDoc: null,
      toastMessage: null,
      rebootingInstanceIds: new Set(),
      bootingInstanceIds: new Set(),
      seenHintKeys: new Set(),
      lastTestFailed: false,
      adInFlight: false,
      plantaoSecondsLeft: 90,
    };

    this.bindEvents();
    this.startSplashSequence();
    this.render();
  }

  private tr(key: string, params?: Record<string, string | number>): string {
    return t(this.save.locale, key as I18nKey, params);
  }

  private money(val: number): string {
    return formatMoney(val, this.save.locale);
  }

  private clearSplashTimers(): void {
    this.splashTimers.forEach((id) => window.clearTimeout(id));
    this.splashTimers = [];
  }

  private clearAuditTimers(): void {
    this.auditTimers.forEach((id) => window.clearTimeout(id));
    this.auditTimers = [];
  }

  private clearStressTimer(): void {
    if (this.stressTimer !== null) {
      window.clearTimeout(this.stressTimer);
      this.stressTimer = null;
    }
  }

  private stopPlantaoTimer(): void {
    if (this.plantaoInterval !== null) {
      window.clearInterval(this.plantaoInterval);
      this.plantaoInterval = null;
    }
  }

  private startPlantaoTimer(): void {
    this.stopPlantaoTimer();
    if (this.session.mode !== 'plantao' || this.session.isSandbox) return;
    this.ui.plantaoSecondsLeft = this.session.mission.plantaoTimeLimitSec;
    this.plantaoInterval = window.setInterval(() => {
      if (this.ui.route !== 'hub' || this.ui.hubTab !== 'rack' || this.session.testingActive || this.ui.auditOpen) {
        return;
      }
      this.ui.plantaoSecondsLeft = Math.max(0, this.ui.plantaoSecondsLeft - 1);
      const timerEl = this.root.querySelector('[data-testid="hud-timer"]');
      if (timerEl) {
        timerEl.textContent = `${this.ui.plantaoSecondsLeft}s`;
      }
      if (this.ui.plantaoSecondsLeft === 0) {
        this.stopPlantaoTimer();
        audioService.error();
        this.ui.diagnosticText = this.save.locale === 'en-US'
          ? 'On-call timer expired! Adjust and retry.'
          : 'Tempo do Plantão esgotado! Ajuste ou reinicie.';
        this.ui.diagnosticSeverity = 'error';
        this.render();
      }
    }, 1000);
  }

  private startSplashSequence(): void {
    this.clearSplashTimers();
    this.ui.splashStep = 1;
    this.splashTimers.push(window.setTimeout(() => { this.ui.splashStep = 2; this.render(); }, 550));
    this.splashTimers.push(window.setTimeout(() => { this.ui.splashStep = 3; this.render(); }, 1100));
    this.splashTimers.push(window.setTimeout(() => { this.ui.splashStep = 4; this.render(); }, 1650));
    this.splashTimers.push(window.setTimeout(() => {
      if (this.ui.route === 'splash') {
        this.ui.route = 'title';
        this.render();
      }
    }, 2400));
  }

  private applyRootThemeClasses(): void {
    document.documentElement.lang = this.save.locale;
    document.body.classList.remove('filter-crt', 'filter-amber');
    if (this.save.visualFilter === 'crt') document.body.classList.add('filter-crt');
    if (this.save.visualFilter === 'amber') document.body.classList.add('filter-amber');
  }

  private getEval(): EvaluationSnapshot {
    return evaluateSession(this.session, this.save);
  }

  private showToast(msg: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.ui.toastMessage = msg;
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.ui.toastMessage = null;
      this.toastTimer = null;
      const el = this.root.querySelector('[data-testid="toast-banner"]');
      if (el) el.remove();
    }, 3500);
  }

  private startMission(missionId: MissionId, mode: PlayMode, isSandbox = false): void {
    this.stopPlantaoTimer();
    this.clearStressTimer();
    this.clearAuditTimers();
    const mission = isSandbox
      ? createSandboxMission(this.ui.sandboxHeightU, this.ui.sandboxDualRack)
      : getMission(missionId);
    this.session = createMissionSession(mission, mode, isSandbox);
    this.ui.selectedMode = mode;
    this.ui.rackLayer = 'rede';
    this.ui.shopOpen = false;
    this.ui.cablesOpen = false;
    this.ui.targetSlot = null;
    this.ui.pendingPartId = null;
    this.ui.selectedPort = null;
    this.ui.inspectedInstanceId = null;
    this.ui.diagnosticText = null;
    this.ui.seenHintKeys.clear();
    this.ui.lastTestFailed = false;
    this.ui.stressOverlayOpen = false;
    this.ui.auditOpen = false;
    this.ui.auditResult = null;
    this.ui.route = 'hub';
    this.ui.hubTab = 'rack';
    audioService.unlockAndStart();
    audioService.setFastTempo(mode === 'plantao');
    audioService.snap();
    this.startPlantaoTimer();
    this.render();
  }

  private installPart(partId: PartId, rackId: RackId, startU: number): void {
    this.ui.lastTestFailed = false;
    const rack = this.session.mission.racks.find((r) => r.id === rackId);
    if (!rack) return;

    const evalSnap = this.getEval();
    const price = getEffectivePartPrice(partId, this.save);
    if (!this.session.isSandbox && price > evalSnap.remainingBudget) {
      audioService.error();
      this.ui.diagnosticText = this.tr('shop.insufficientBudget');
      this.ui.diagnosticSeverity = 'error';
      this.render();
      return;
    }

    const check = canPlaceUnit(this.session.units, rack, partId, startU);
    if (!check.ok) {
      audioService.error();
      this.ui.diagnosticText = this.tr(check.reasonKey ?? 'shop.noSpace', check.params);
      this.ui.diagnosticSeverity = 'error';
      this.render();
      return;
    }

    const part = getPart(partId);
    const sameRackPdus = this.session.units.filter(
      (u) => u.rackId === rackId && getPart(u.partId).isPowerSource && !getPart(u.partId).isUps,
    );
    const unit: RackUnitInstance = {
      instanceId: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      partId,
      rackId,
      startU,
      heightU: part.heightU,
      screwed: true,
      clientOwned: false,
      frozen: false,
      line: part.isPowerSource && !part.isUps ? (sameRackPdus.length % 2 === 1 ? 'B' : 'A') : undefined,
    };

    this.session.units.push(unit);
    if (partId === 'GUIDE_1U') {
      // Automatically route existing front cables on this rack through the new guide
      this.session.cables.forEach((c) => {
        if (c.side === 'front') {
          const uA = this.session.units.find((u) => u.instanceId === c.fromInstanceId);
          const uB = this.session.units.find((u) => u.instanceId === c.toInstanceId);
          if (uA?.rackId === rackId && uB?.rackId === rackId) {
            c.routedThroughGuideId = unit.instanceId;
          }
        }
      });
      audioService.guide();
    } else {
      audioService.snap();
    }

    this.ui.targetSlot = null;
    this.ui.pendingPartId = null;
    this.ui.shopOpen = false;
    this.ui.diagnosticText = null;
    this.render();
  }

  private handlePortTap(instanceId: string, portId: string): void {
    const unit = this.session.units.find((u) => u.instanceId === instanceId);
    if (!unit) return;
    const pSpec = getPortSpec(unit.partId, portId);
    if (!pSpec) return;

    const existing = this.session.cables.find(
      (c) =>
        (c.fromInstanceId === instanceId && c.fromPortId === portId) ||
        (c.toInstanceId === instanceId && c.toPortId === portId),
    );

    if (!this.ui.selectedPort) {
      if (existing) {
        this.session.cables = this.session.cables.filter((c) => c.id !== existing.id);
        audioService.unplug();
        this.render();
        return;
      }
      this.ui.selectedPort = { instanceId, portId, side: pSpec.side };
      audioService.plug();
      this.render();
      return;
    }

    if (this.ui.selectedPort.instanceId === instanceId && this.ui.selectedPort.portId === portId) {
      this.ui.selectedPort = null;
      this.render();
      return;
    }

    const valid = canConnectPorts(
      this.session.units,
      this.session.cables,
      this.ui.selectedPort.instanceId,
      this.ui.selectedPort.portId,
      instanceId,
      portId,
    );

    if (!valid.ok || !valid.kind || !valid.side) {
      audioService.error();
      this.ui.diagnosticText = this.tr(
        valid.reasonKey === 'diag.portOccupied'
          ? 'diag.portOccupied'
          : valid.reasonKey === 'diag.sameDevice'
            ? 'diag.sameUnitLoop'
            : 'diag.incompatiblePorts',
        { from: this.ui.selectedPort.portId, to: portId },
      );
      this.ui.diagnosticSeverity = 'error';
      this.ui.selectedPort = null;
      this.render();
      return;
    }

    // Color based on cable kind & cosmetic theme
    let color = '#FFB000';
    if (valid.kind === 'liquid') {
      color = '#00E7FC';
    } else if (valid.kind === 'power') {
      color = pSpec.line === 'B' ? '#5AA0FF' : '#FFB000';
    } else if (this.save.selectedCableTheme === 'neon' && this.save.entitlements.cablesNeon) {
      color = '#FF3DF0';
    } else if (pSpec.kind === 'ib_400g') {
      color = '#19F0FF';
    } else if (pSpec.kind === 'fiber_100g' || pSpec.kind === 'fiber_10g') {
      color = '#2FD0C0';
    } else if (pSpec.kind === 'wan_isp') {
      color = '#FF7A1A';
    } else if (pSpec.kind === 'patch_out') {
      color = '#3DFF86';
    } else {
      color = '#FFD23F';
    }

    const fromUnit = this.session.units.find((u) => u.instanceId === this.ui.selectedPort!.instanceId);
    const guideUnit =
      valid.side === 'front' && fromUnit && fromUnit.rackId === unit.rackId
        ? this.session.units.find((u) => u.rackId === unit.rackId && u.partId === 'GUIDE_1U')
        : undefined;

    this.session.cables.push({
      id: `cab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      side: valid.side,
      kind: valid.kind,
      fromInstanceId: this.ui.selectedPort.instanceId,
      fromPortId: this.ui.selectedPort.portId,
      toInstanceId: instanceId,
      toPortId: portId,
      routedThroughGuideId: guideUnit?.instanceId,
      color,
    });

    // Lock bolts back when cable attached
    if (fromUnit) fromUnit.screwed = true;
    unit.screwed = true;
    this.ui.selectedPort = null;
    this.ui.diagnosticText = null;
    this.ui.seenHintKeys.clear();
    this.ui.lastTestFailed = false;
    audioService.plug();
    this.render();
  }

  private runPowerStressSequence(): void {
    if (this.session.testingActive) return;
    const evalSnap = this.getEval();
    if (!evalSnap.operationalOk) {
      audioService.error();
      if (this.session.units.length > 0) {
        this.ui.lastTestFailed = true;
      }
      const first = evalSnap.issues[0];
      this.ui.diagnosticText = first ? this.tr(first.messageKey, first.params) : this.tr('pwr.FALHA.sub');
      this.ui.diagnosticSeverity = 'error';
      this.render();
      return;
    }

    // Start Boot + Stress Test
    this.session.testingActive = true;
    this.session.stressExtraHeatC = this.session.mission.stressEvent.extraHeatC;
    this.session.stressExtraWatts = this.session.mission.stressEvent.extraWatts;
    this.session.phaseATrippedRack = this.session.mission.stressEvent.phaseATripRack ?? null;
    this.session.blackoutActive = Boolean(this.session.mission.stressEvent.blackoutSec);

    this.ui.stressOverlayOpen = true;
    this.ui.stressProgressPct = 10;
    this.ui.stressFailedMsg = null;
    this.ui.stressCrisisActive = 'none';
    this.ui.stressValveTaps = 0;
    this.ui.stressLog = this.tr('stress.booting');
    audioService.setFastTempo(true);
    audioService.boot(0);
    this.render();

    const stressEv = this.session.mission.stressEvent;
    const activeUnits = this.session.units.filter((u) => !getPart(u.partId).isPassive);
    let step = 0;

    const advance = () => {
      if (!this.session.testingActive) return;
      step += 1;

      if (step === 1) {
        activeUnits.forEach((u) => this.ui.bootingInstanceIds.add(u.instanceId));
        this.ui.stressProgressPct = 35;
        this.ui.stressLog = this.tr(stressEv.titleKey);
        audioService.boot(1);
        this.updateStressOverlayInPlace();
        this.stressTimer = window.setTimeout(advance, this.session.mode === 'zen' ? 350 : 550);
        return;
      }

      this.ui.bootingInstanceIds.clear();

      if (step === 2) {
        // Re-check thermal/power under stress spikes!
        const underStress = this.getEval();
        if (!underStress.operationalOk) {
          this.session.testingActive = false;
          this.session.stressExtraHeatC = 0;
          this.session.stressExtraWatts = 0;
          this.session.phaseATrippedRack = null;
          this.session.blackoutActive = false;
          const err = underStress.issues[0];
          this.ui.stressFailedMsg = err ? this.tr(err.messageKey, err.params) : this.tr('stress.failedTitle');
          audioService.error();
          this.render();
          return;
        }

        this.ui.stressProgressPct = 65;
        if (!this.session.isSandbox && this.session.mode !== 'zen' && stressEv.interactiveAction === 'hotswap') {
          this.ui.stressCrisisActive = 'hotswap';
          this.ui.stressLog = this.tr(stressEv.descKey);
          audioService.error();
          this.render();
          this.stressTimer = window.setTimeout(() => {
            if (!this.session.testingActive || this.ui.stressCrisisActive !== 'hotswap') return;
            this.session.testingActive = false;
            this.session.stressExtraHeatC = 0;
            this.session.stressExtraWatts = 0;
            this.session.phaseATrippedRack = null;
            this.session.blackoutActive = false;
            this.ui.lastTestFailed = true;
            this.ui.stressCrisisActive = 'none';
            this.ui.stressFailedMsg = this.tr('stress.failedTitle');
            audioService.error();
            this.render();
          }, 12_000);
          return; // Waits for user tap on crisis-hotswap-btn
        }
        if (!this.session.isSandbox && this.session.mode !== 'zen' && stressEv.interactiveAction === 'pressure_valve') {
          this.ui.stressCrisisActive = 'pressure_valve';
          this.ui.stressValveTaps = 0;
          this.ui.stressLog = this.tr(stressEv.descKey);
          audioService.error();
          this.render();
          this.stressTimer = window.setTimeout(() => {
            if (!this.session.testingActive || this.ui.stressCrisisActive !== 'pressure_valve') return;
            this.session.testingActive = false;
            this.session.stressExtraHeatC = 0;
            this.session.stressExtraWatts = 0;
            this.session.phaseATrippedRack = null;
            this.session.blackoutActive = false;
            this.ui.lastTestFailed = true;
            this.ui.stressCrisisActive = 'none';
            this.ui.stressFailedMsg = this.tr('stress.failedTitle');
            audioService.error();
            this.render();
          }, 12_000);
          return; // Waits for user taps on crisis-valve-btn
        }

        audioService.boot(2);
        this.updateStressOverlayInPlace();
        this.stressTimer = window.setTimeout(advance, this.session.mode === 'zen' ? 350 : 550);
        return;
      }

      // Finish stress test -> Audit!
      this.finishStressTest();
    };

    this.stressTimer = window.setTimeout(advance, 380);
  }

  private updateStressOverlayInPlace(): void {
    const existing = this.root.querySelector('[data-testid="stress-overlay"]')?.parentElement;
    if (!existing) {
      this.render();
      return;
    }
    const wrapper = document.createElement('div');
    wrapper.innerHTML = this.renderStressOverlay().trim();
    if (wrapper.firstElementChild) {
      existing.replaceWith(wrapper.firstElementChild);
    }
  }

  private finishStressTest(): void {
    this.ui.stressProgressPct = 100;
    this.ui.stressCrisisActive = 'none';
    this.ui.stressLog = this.tr('stress.crisisCleared');
    audioService.boot(3);
    this.render();

    window.setTimeout(() => {
      const finalEval = this.getEval();
      this.session.testingActive = false;
      this.session.stressExtraHeatC = 0;
      this.session.stressExtraWatts = 0;
      this.session.phaseATrippedRack = null;
      this.session.blackoutActive = false;
      this.ui.stressOverlayOpen = false;
      audioService.setFastTempo(false);

      if (this.session.isSandbox) {
        audioService.fanfare();
        this.ui.diagnosticText = this.tr('diag.allGreen');
        this.ui.diagnosticSeverity = 'info';
        this.render();
        return;
      }

      const audit = computeAuditResult(this.session, this.save, finalEval);
      applyMissionCompletion(this.save, this.session.mission.id, this.session.mode, audit);
      this.openAuditReveal(audit);
    }, 350);
  }

  private openAuditReveal(audit: AuditResult): void {
    this.clearAuditTimers();
    this.ui.auditOpen = true;
    this.ui.auditResult = audit;
    this.ui.auditVisibleCriteria = 0;
    this.ui.auditLitBolts = 0;
    this.ui.auditRevealDone = false;
    this.render();

    let lit = 0;
    audit.criteria.forEach((c, idx) => {
      const id = window.setTimeout(() => {
        this.ui.auditVisibleCriteria = idx + 1;
        if (c.passed && lit < audit.finalBolts) {
          lit += 1;
          this.ui.auditLitBolts = lit;
          audioService.boltPing(lit - 1);
        } else {
          audioService.boltMiss();
        }
        this.updateAuditModalInPlace(audit);
      }, 260 + idx * 420);
      this.auditTimers.push(id);
    });

    const endId = window.setTimeout(() => {
      this.ui.auditLitBolts = audit.finalBolts;
      this.ui.auditRevealDone = true;
      audioService.fanfare();
      this.updateAuditModalInPlace(audit);
    }, 2450);
    this.auditTimers.push(endId);
  }

  private updateAuditModalInPlace(audit: AuditResult): void {
    const existing = this.root.querySelector('[data-testid="contract-audit"]')?.parentElement;
    if (!existing) {
      this.render();
      return;
    }
    const wrapper = document.createElement('div');
    wrapper.innerHTML = this.renderContractAudit(audit).trim();
    if (wrapper.firstElementChild) {
      existing.replaceWith(wrapper.firstElementChild);
    }
  }

  private buildRackCardPayload(): RackCardPayload {
    const evalSnap = this.getEval();
    const rec = this.save.missions[this.session.mission.id];
    const rackA = this.session.mission.racks[0]!;
    return {
      title: this.session.isSandbox ? 'SANDBOX RACK' : this.tr(this.session.mission.titleKey),
      subtitle: `${rackA.label} · ${this.session.units.length} UNITS`,
      rackHeightU: rackA.heightU,
      units: this.session.units,
      cables: this.session.cables,
      totalWatts: evalSnap.totalWatts,
      tempC: evalSnap.maxTempC,
      bolts: rec?.bestBolts || 5,
      grade: rec?.bestGrade || 'S',
    };
  }

  // =========================================================
  // EVENT DELEGATION
  // =========================================================
  private bindEvents(): void {
    this.root.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      if (!action) return;
      void this.handleAction(action, target);
    });

    this.root.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement | null;
      if (!input || input.dataset.testid !== 'settings-import-save-input') return;
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        const res = importSaveFromJson(text);
        if (res.ok) {
          this.save = res.save;
          audioService.syncSettings(this.save.audio);
          audioService.fanfare();
          this.showToast(this.save.locale === 'en-US' ? 'Backup imported!' : 'Backup JSON importado!');
        } else {
          audioService.error();
          this.showToast(this.save.locale === 'en-US' ? 'Invalid JSON backup.' : 'Arquivo JSON inválido.');
        }
      });
    });

    window.addEventListener('resize', () => {
      if (this.ui.route === 'hub' && this.ui.hubTab === 'rack') {
        requestAnimationFrame(() => this.drawCablesSvg());
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      this.handleBackNavigation();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        audioService.stopMusic();
      } else if (this.save.audio.musicEnabled && this.ui.route !== 'splash') {
        audioService.startMusic();
      }
    });

    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) {
          audioService.stopMusic();
        } else if (this.save.audio.musicEnabled && this.ui.route !== 'splash') {
          audioService.startMusic();
        }
      });

      void CapApp.addListener('backButton', ({ canGoBack }) => {
        if (this.handleBackNavigation()) return;
        if (!canGoBack) {
          void CapApp.minimizeApp();
        }
      });
    }
  }

  private handleBackNavigation(): boolean {
    if (this.ui.legalDoc) { this.ui.legalDoc = null; this.render(); return true; }
    if (this.ui.settingsOpen) { this.ui.settingsOpen = false; this.render(); return true; }
    if (this.ui.auditOpen) { this.ui.auditOpen = false; this.render(); return true; }
    if (this.ui.shopOpen) { this.ui.shopOpen = false; this.render(); return true; }
    if (this.ui.cablesOpen) { this.ui.cablesOpen = false; this.render(); return true; }
    if (this.ui.inspectedInstanceId) { this.ui.inspectedInstanceId = null; this.render(); return true; }
    if (this.ui.route === 'briefing' || this.ui.route === 'sandbox' || this.ui.route === 'pro_store') {
      this.ui.route = this.ui.route === 'briefing' ? 'hub' : 'title';
      if (this.ui.route === 'hub') this.ui.hubTab = 'missoes';
      this.render();
      return true;
    }
    if (this.ui.route === 'hub' && this.ui.hubTab !== 'missoes') {
      this.ui.hubTab = 'missoes';
      this.render();
      return true;
    }
    if (this.ui.route === 'hub' && this.ui.hubTab === 'missoes') {
      this.ui.route = 'title';
      this.render();
      return true;
    }
    return false;
  }

  private async handleAction(action: string, el: HTMLElement): Promise<void> {
    switch (action) {
      case 'skip-splash':
        this.clearSplashTimers();
        audioService.unlockAndStart();
        this.ui.route = 'title';
        this.render();
        break;

      case 'title-play':
        audioService.unlockAndStart();
        audioService.tab();
        this.ui.route = 'hub';
        this.ui.hubTab = 'missoes';
        this.render();
        break;

      case 'title-mode': {
        audioService.unlockAndStart();
        audioService.tab();
        const m = el.dataset.mode;
        if (m === 'campanha') {
          this.ui.route = 'hub';
          this.ui.hubTab = 'missoes';
        } else if (m === 'plantao') {
          this.ui.selectedMode = 'plantao';
          this.ui.route = 'hub';
          this.ui.hubTab = 'missoes';
        } else if (m === 'sandbox') {
          this.ui.route = 'sandbox';
        }
        this.render();
        break;
      }

      case 'open-pro':
        audioService.tab();
        this.ui.route = 'pro_store';
        this.render();
        break;

      case 'back-title':
        this.clearStressTimer();
        this.session.testingActive = false;
        this.ui.stressOverlayOpen = false;
        audioService.setFastTempo(false);
        audioService.tab();
        this.ui.route = 'title';
        this.render();
        break;

      case 'hub-tab': {
        const tab = el.dataset.tab as HubTab;
        if (!tab) return;
        this.clearStressTimer();
        this.session.testingActive = false;
        this.ui.stressOverlayOpen = false;
        audioService.setFastTempo(false);
        audioService.tab();
        this.ui.route = 'hub';
        this.ui.hubTab = tab;
        this.ui.shopOpen = false;
        this.ui.cablesOpen = false;
        this.ui.inspectedInstanceId = null;
        this.render();
        break;
      }

      case 'open-briefing': {
        const mId = el.dataset.mission as MissionId;
        if (!mId || !isMissionUnlocked(this.save, mId)) {
          audioService.locked();
          return;
        }
        audioService.tab();
        this.ui.briefingMissionId = mId;
        this.ui.route = 'briefing';
        this.render();
        break;
      }

      case 'select-mode': {
        const mode = el.dataset.mode as PlayMode;
        if (!mode) return;
        audioService.tab();
        this.ui.selectedMode = mode;
        this.render();
        break;
      }

      case 'start-briefed':
        this.startMission(this.ui.briefingMissionId, this.ui.selectedMode, false);
        break;

      case 'switch-rack': {
        const rId = el.dataset.rack as RackId;
        if (rId) {
          this.session.selectedRackId = rId;
          audioService.tab();
          this.render();
        }
        break;
      }

      case 'switch-layer': {
        const l = el.dataset.layer as RackLayer;
        if (l) {
          this.ui.rackLayer = l;
          this.ui.selectedPort = null;
          audioService.tab();
          this.render();
        }
        break;
      }

      case 'toggle-ir':
        this.ui.irHeatmapOn = !this.ui.irHeatmapOn;
        audioService.tab();
        this.render();
        break;

      case 'tap-empty-slot': {
        const rackId = el.dataset.rack as RackId;
        const startU = Number(el.dataset.u);
        if (!rackId || !startU) return;
        if (this.ui.pendingPartId) {
          this.installPart(this.ui.pendingPartId, rackId, startU);
        } else {
          this.ui.targetSlot = { rackId, startU };
          this.ui.shopOpen = true;
          this.ui.cablesOpen = false;
          this.ui.inspectedInstanceId = null;
          audioService.tab();
          this.render();
        }
        break;
      }

      case 'tap-unit': {
        const instId = el.dataset.instance;
        if (!instId) return;
        this.ui.inspectedInstanceId = instId;
        this.ui.shopOpen = false;
        this.ui.cablesOpen = false;
        audioService.tab();
        this.render();
        break;
      }

      case 'tap-port': {
        const instId = el.dataset.instance;
        const portId = el.dataset.port;
        if (instId && portId) this.handlePortTap(instId, portId);
        break;
      }

      case 'open-shop':
        this.ui.shopOpen = true;
        this.ui.cablesOpen = false;
        this.ui.inspectedInstanceId = null;
        audioService.tab();
        this.render();
        break;

      case 'close-shop':
        this.ui.shopOpen = false;
        this.ui.targetSlot = null;
        this.render();
        break;

      case 'shop-filter':
        this.ui.shopFilter = (el.dataset.filter as ShopFilter) ?? 'all';
        audioService.tab();
        this.render();
        break;

      case 'shop-buy': {
        const partId = el.dataset.part as PartId;
        if (!partId) return;
        if (this.ui.targetSlot) {
          this.installPart(partId, this.ui.targetSlot.rackId, this.ui.targetSlot.startU);
        } else {
          // Auto-pick lowest valid slot on selected rack or mark pending
          const rack = this.session.mission.racks.find((r) => r.id === this.session.selectedRackId)!;
          let placed = false;
          for (let u = 1; u <= rack.heightU; u += 1) {
            if (canPlaceUnit(this.session.units, rack, partId, u).ok) {
              this.installPart(partId, rack.id, u);
              placed = true;
              break;
            }
          }
          if (!placed) {
            this.ui.pendingPartId = partId;
            this.ui.shopOpen = false;
            audioService.error();
            this.render();
          }
        }
        break;
      }

      case 'open-cables':
        this.ui.cablesOpen = true;
        this.ui.shopOpen = false;
        this.ui.inspectedInstanceId = null;
        audioService.tab();
        this.render();
        break;

      case 'close-cables':
        this.ui.cablesOpen = false;
        this.render();
        break;

      case 'unplug-cable': {
        const cId = el.dataset.cable;
        if (cId) {
          this.session.cables = this.session.cables.filter((c) => c.id !== cId);
          this.ui.lastTestFailed = false;
          audioService.unplug();
          this.render();
        }
        break;
      }

      case 'clear-cables':
        this.session.cables = [];
        this.ui.selectedPort = null;
        this.ui.lastTestFailed = false;
        audioService.unplug();
        this.render();
        break;

      case 'autosnap-cables': {
        if ((this.save.vaultUpgrades.auto_snap_pro ?? 0) <= 0) {
          audioService.locked();
          return;
        }
        for (const c of this.session.cables) {
          if (c.side !== 'front') continue;
          const uA = this.session.units.find((u) => u.instanceId === c.fromInstanceId);
          const uB = this.session.units.find((u) => u.instanceId === c.toInstanceId);
          if (uA && uB && uA.rackId === uB.rackId) {
            const g = this.session.units.find((u) => u.rackId === uA.rackId && u.partId === 'GUIDE_1U');
            if (g) c.routedThroughGuideId = g.instanceId;
          }
        }
        audioService.guide();
        this.render();
        break;
      }

      case 'close-inspector':
        this.ui.inspectedInstanceId = null;
        this.render();
        break;

      case 'inspector-unscrew': {
        const unit = this.session.units.find((u) => u.instanceId === this.ui.inspectedInstanceId);
        if (!unit) return;
        const cableCount = getUnitCableCount(this.session.cables, unit.instanceId);
        if (cableCount > 0) {
          audioService.locked();
          this.ui.diagnosticText = this.tr('inspector.unplugFirst');
          this.ui.diagnosticSeverity = 'warning';
          this.render();
          return;
        }
        unit.screwed = !unit.screwed;
        if (unit.screwed) audioService.snap(); else audioService.unscrew();
        this.render();
        break;
      }

      case 'inspector-eject': {
        const unit = this.session.units.find((u) => u.instanceId === this.ui.inspectedInstanceId);
        if (!unit) return;
        if (getUnitCableCount(this.session.cables, unit.instanceId) > 0 || unit.screwed) {
          audioService.locked();
          return;
        }
        this.session.units = this.session.units.filter((u) => u.instanceId !== unit.instanceId);
        this.ui.inspectedInstanceId = null;
        this.ui.lastTestFailed = false;
        audioService.unplug();
        this.render();
        break;
      }

      case 'inspector-reboot': {
        const unit = this.session.units.find((u) => u.instanceId === this.ui.inspectedInstanceId);
        if (!unit) return;
        this.ui.rebootingInstanceIds.add(unit.instanceId);
        audioService.reboot();
        this.render();
        window.setTimeout(() => {
          unit.frozen = false;
          this.ui.rebootingInstanceIds.delete(unit.instanceId);
          this.save.stats.totalReboots += 1;
          evaluateRelicsAndAchievements(this.save);
          persistSave(this.save);
          this.ui.diagnosticText = null;
          audioService.plug();
          this.render();
        }, 650);
        break;
      }

      case 'inspector-switch-line': {
        const unit = this.session.units.find((u) => u.instanceId === this.ui.inspectedInstanceId);
        if (!unit) return;
        unit.line = unit.line === 'B' ? 'A' : 'B';
        audioService.tab();
        this.render();
        break;
      }

      case 'smart-hint': {
        const hint = computeSmartHint(this.getEval());
        const hintSig = `${hint.messageKey}:${JSON.stringify(hint.params ?? {})}`;
        if (!this.ui.seenHintKeys.has(hintSig)) {
          this.ui.seenHintKeys.add(hintSig);
          this.session.freeHintsUsed += 1;
        }
        this.ui.diagnosticText = this.tr(hint.messageKey, hint.params);
        this.ui.diagnosticSeverity = 'warning';
        audioService.tab();
        this.render();
        break;
      }

      case 'ad-hint': {
        const res = await monetizationService.showRewardedAd(this.save, 'free_diagnostic_hint');
        if (res.rewarded) {
          this.session.adHintsUsed += 1;
          const hint = computeSmartHint(this.getEval());
          this.ui.diagnosticText = this.tr(hint.messageKey, hint.params);
          this.ui.diagnosticSeverity = 'info';
          audioService.plug();
          this.render();
        }
        break;
      }

      case 'pwr-test':
        this.runPowerStressSequence();
        break;

      case 'crisis-hotswap':
        this.clearStressTimer();
        this.save.stats.totalHotSwaps += 1;
        evaluateRelicsAndAchievements(this.save);
        persistSave(this.save);
        this.finishStressTest();
        break;

      case 'crisis-valve': {
        const req = this.session.mission.stressEvent.requiredTaps ?? 5;
        this.ui.stressValveTaps += 1;
        audioService.snap();
        if (this.ui.stressValveTaps >= req) {
          this.clearStressTimer();
          this.finishStressTest();
        } else {
          this.render();
        }
        break;
      }

      case 'stress-retry':
        this.ui.stressOverlayOpen = false;
        this.ui.stressFailedMsg = null;
        this.render();
        break;

      case 'audit-2x-ad': {
        const audit = this.ui.auditResult;
        if (!audit || !audit.canDoubleWithAd || this.ui.adInFlight) return;
        this.ui.adInFlight = true;
        try {
          const res = await monetizationService.showRewardedAd(this.save, 'double_payout');
          if (res.rewarded && audit.canDoubleWithAd) {
            this.save.vaultBalance += audit.vaultDelta;
            this.save.missions[this.session.mission.id].claimedDoubledAd = true;
            audit.canDoubleWithAd = false;
            audit.totalPayout += audit.vaultDelta;
            persistSave(this.save);
            audioService.fanfare();
            this.render();
          }
        } finally {
          this.ui.adInFlight = false;
        }
        break;
      }

      case 'audit-next': {
        this.ui.auditOpen = false;
        const idx = MISSIONS.findIndex((m) => m.id === this.session.mission.id);
        const next = MISSIONS[idx + 1];
        if (next) {
          this.ui.briefingMissionId = next.id;
          this.ui.route = 'briefing';
        } else {
          this.ui.route = 'hub';
          this.ui.hubTab = 'missoes';
        }
        audioService.tab();
        this.render();
        break;
      }

      case 'vault-buy': {
        const id = el.dataset.upgrade as VaultUpgradeId;
        if (!id) return;
        const cur = this.save.vaultUpgrades[id] ?? 0;
        const price = getNextVaultUpgradePrice(id, cur);
        if (price === null || this.save.vaultBalance < price) {
          audioService.error();
          return;
        }
        this.save.vaultBalance -= price;
        this.save.vaultUpgrades[id] = cur + 1;
        evaluateRelicsAndAchievements(this.save);
        persistSave(this.save);
        audioService.fanfare();
        this.render();
        break;
      }

      case 'museum-tab': {
        const tab = el.dataset.mtab as 'pecas' | 'conquistas' | 'cartao';
        if (tab) {
          this.ui.museumTab = tab;
          audioService.tab();
          this.render();
        }
        break;
      }

      case 'export-rack-card':
        audioService.snap();
        downloadRackCardPng(this.buildRackCardPayload());
        break;

      case 'sandbox-height':
        this.ui.sandboxHeightU = Number(el.dataset.height) || 12;
        this.session = createMissionSession(
          createSandboxMission(this.ui.sandboxHeightU, this.ui.sandboxDualRack),
          'zen',
          true,
        );
        audioService.tab();
        this.render();
        break;

      case 'sandbox-dual':
        this.ui.sandboxDualRack = !this.ui.sandboxDualRack;
        this.session = createMissionSession(
          createSandboxMission(this.ui.sandboxHeightU, this.ui.sandboxDualRack),
          'zen',
          true,
        );
        audioService.tab();
        this.render();
        break;

      case 'sandbox-start':
        if (!isSandboxUnlocked(this.save)) {
          audioService.locked();
          return;
        }
        this.startMission('M10', 'zen', true);
        break;

      case 'iap-buy': {
        const sku = el.dataset.sku as SkuId;
        if (!sku) return;
        const res = await monetizationService.purchaseSku(this.save, sku);
        if (res.ok) {
          audioService.fanfare();
          this.render();
        }
        break;
      }

      case 'iap-restore': {
        await monetizationService.restorePurchases(this.save);
        audioService.plug();
        this.showToast(this.save.locale === 'en-US' ? 'Purchases restored!' : 'Compras restauradas!');
        break;
      }

      case 'open-settings':
        this.ui.settingsOpen = true;
        audioService.tab();
        this.render();
        break;

      case 'close-settings':
        this.ui.settingsOpen = false;
        this.render();
        break;

      case 'toggle-topbar-audio':
        this.save.audio.musicEnabled = !this.save.audio.musicEnabled;
        audioService.syncSettings(this.save.audio);
        persistSave(this.save);
        this.render();
        break;

      case 'set-lang': {
        const locale = el.dataset.lang === 'en' ? 'en-US' : 'pt-BR';
        this.save.locale = locale as Locale;
        persistSave(this.save);
        audioService.tab();
        this.render();
        break;
      }

      case 'toggle-music':
        this.save.audio.musicEnabled = !this.save.audio.musicEnabled;
        audioService.syncSettings(this.save.audio);
        persistSave(this.save);
        this.render();
        break;

      case 'toggle-sfx':
        this.save.audio.sfxEnabled = !this.save.audio.sfxEnabled;
        audioService.syncSettings(this.save.audio);
        persistSave(this.save);
        this.render();
        break;

      case 'set-filter': {
        const f = el.dataset.filter as VisualFilter;
        if (f !== 'none' && !this.save.entitlements.themeRetro && !this.save.entitlements.sysadminPro) {
          audioService.locked();
          return;
        }
        this.save.visualFilter = f;
        persistSave(this.save);
        audioService.tab();
        this.render();
        break;
      }

      case 'open-legal':
        this.ui.legalDoc = el.dataset.doc === 'privacy' ? 'privacy' : 'tos';
        audioService.tab();
        this.render();
        break;

      case 'close-legal':
        this.ui.legalDoc = null;
        this.render();
        break;

      case 'trigger-ump':
        await monetizationService.requestUmpConsent(true);
        audioService.plug();
        this.showToast(this.save.locale === 'en-US' ? 'Ad consent preferences updated (UMP).' : 'Preferências UMP atualizadas.');
        break;

      case 'export-save': {
        const json = exportSaveAsJson(this.save);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'rackou-save-v1.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        audioService.snap();
        break;
      }

      case 'reset-campaign':
        this.ui.resetConfirmOpen = true;
        audioService.tab();
        this.render();
        break;

      case 'reset-campaign-cancel':
        this.ui.resetConfirmOpen = false;
        this.render();
        break;

      case 'reset-campaign-confirm': {
        this.ui.resetConfirmOpen = false;
        const fresh = createDefaultSave(this.save.locale);
        fresh.entitlements = { ...this.save.entitlements };
        this.save = fresh;
        persistSave(this.save);
        this.session = createMissionSession(getMission('M1'), 'padrao', false);
        audioService.unplug();
        this.render();
        break;
      }
    }
  }

  // =========================================================
  // RENDERERS
  // =========================================================
  private render(): void {
    this.applyRootThemeClasses();
    let content = '';
    if (this.ui.route === 'splash') content = this.renderSplash();
    else if (this.ui.route === 'title') content = this.renderTitle();
    else if (this.ui.route === 'briefing') content = this.renderBriefing();
    else if (this.ui.route === 'sandbox') content = this.renderSandbox();
    else if (this.ui.route === 'pro_store') content = this.renderProStore();
    else content = this.renderHub();

    const modals = `${this.ui.settingsOpen && !this.ui.resetConfirmOpen ? this.renderSettingsModal() : ''}${this.ui.legalDoc ? this.renderLegalModal() : ''}${this.ui.resetConfirmOpen ? this.renderResetConfirmModal() : ''}`;

    this.root.innerHTML = `
      <div class="mx-auto flex h-dvh w-full max-w-[430px] flex-col bg-[#0E0F0E] text-[#ECEFE9] shadow-2xl relative overflow-hidden" style="padding-top:var(--sat);padding-bottom:var(--sab);">
        ${content}
        ${modals}
      </div>
    `;

    if (this.ui.route === 'hub' && this.ui.hubTab === 'rack') {
      requestAnimationFrame(() => this.drawCablesSvg());
    }
    if (this.ui.route === 'hub' && this.ui.hubTab === 'museu' && this.ui.museumTab === 'cartao') {
      const canvas = this.root.querySelector<HTMLCanvasElement>('#museum-rack-card-canvas');
      if (canvas) renderRackCardToCanvas(canvas, this.buildRackCardPayload());
    }
  }

  private renderSplash(): string {
    const step = this.ui.splashStep;
    const stepKeys = ['splash.step1', 'splash.step2', 'splash.step3', 'splash.step4'];
    const currentText = this.tr(stepKeys[Math.min(3, step - 1)]!);

    return `
      <section data-testid="splash-screen" class="flex flex-1 flex-col items-center justify-between bg-[#041014] px-6 py-8 text-center">
        <div class="w-full flex justify-end">
          <button data-testid="splash-skip-btn" data-action="skip-splash" class="px-3 py-1.5 rounded border border-[#00E7FC]/40 bg-[#071B22] font-mono text-xs font-bold text-[#00E7FC]">
            ${this.tr('splash.skip')}
          </button>
        </div>

        <div class="flex flex-col items-center gap-5 w-full max-w-[320px]">
          <img src="./brand/rackou-logo.png" alt="RackÓU" class="pixel-art w-56 h-auto" />

          <!-- Mini animated 4U assembling rack -->
          <div data-testid="splash-mini-rack" class="w-full rounded-lg border-2 border-[#00E7FC]/50 bg-[#09161D] p-3 space-y-1.5">
            <div class="h-2 rack-hazard-stripe rounded-sm mb-2"></div>
            ${[4, 3, 2, 1].map((u) => {
              const installed = step >= 5 - u;
              const colors = ['#CFC8B0', '#2A8F85', '#6C5CE7', '#5E3D14'];
              return `
                <div class="h-8 rounded border flex items-center justify-between px-2 font-mono text-xs transition-all ${installed ? 'border-[#041014]' : 'border-dashed border-[#425061] bg-[#041014]'}"
                  style="${installed ? `background:${colors[4 - u]}; color:${u === 4 ? '#0E0F0E' : '#FDFDFD'}` : ''}">
                  <span>U${u}</span>
                  <span>${installed ? ['MODEM', 'ROUTER', 'SWITCH', 'PDU'][4 - u] : '...'}</span>
                  <span class="w-2.5 h-2.5 ${installed ? 'bg-[#3DFF86]' : 'bg-[#384454]'}"></span>
                </div>
              `;
            }).join('')}
          </div>

          <div class="w-full space-y-1.5">
            <div class="flex gap-1 h-2.5 w-full">
              ${[1, 2, 3, 4].map((i) => `<span class="flex-1 ${i <= step ? 'bg-[#00E7FC]' : 'bg-[#102630]'}"></span>`).join('')}
            </div>
            <p class="font-mono text-xs text-[#00E7FC]">${escapeHtml(currentText)}</p>
          </div>

          <div class="w-full space-y-1.5 pt-1">
            <div class="font-mono text-xs text-[#9AA39C]">${this.tr('splash.modesLabel')}</div>
            <div class="grid grid-cols-3 gap-1.5 font-mono text-xs font-bold">
              <span class="py-1 rounded border border-[#00E7FC]/40 bg-[#071B22] text-[#00E7FC]">${this.tr('splash.modeZen')}</span>
              <span class="py-1 rounded border border-[#FCA835]/50 bg-[#1B150A] text-[#FCA835]">${this.tr('splash.modePadrao')}</span>
              <span class="py-1 rounded border border-[#FF7A1A]/50 bg-[#22120A] text-[#FF7A1A]">${this.tr('splash.modePlantao')}</span>
            </div>
          </div>
        </div>

        <div class="font-mono text-xs text-[#9AA39C]">${APP_CONFIG.studioName} · ${getFormattedVersion()}</div>
      </section>
    `;
  }

  private renderTitle(): string {
    const done = getCompletedMissionCount(this.save);
    const sandboxOpen = isSandboxUnlocked(this.save);

    return `
      <section data-testid="title-screen" class="flex flex-1 flex-col justify-between bg-[#041014] px-5 py-6">
        <div class="flex items-center justify-between">
          <span class="font-mono text-xs font-bold text-[#00E7FC]">${getFormattedVersion()}</span>
          <div class="flex items-center gap-2">
            <button data-testid="title-pro-btn" data-action="open-pro" class="min-h-[44px] px-3 py-2 rounded border border-[#FCA835] bg-[#1E1608] font-mono text-xs font-bold text-[#FCA835] flex items-center gap-1.5">
              ${pxIcon('proCrown', 14, '#FCA835')}
              <span>${this.save.entitlements.sysadminPro ? 'PRO ✓' : 'PRO'}</span>
            </button>
            <button data-testid="title-settings-btn" data-action="open-settings" class="w-11 h-11 rounded border border-[#425061] bg-[#081A22] flex items-center justify-center text-[#00E7FC]" aria-label="Settings">
              ${pxIcon('gear', 18, '#00E7FC')}
            </button>
          </div>
        </div>

        <div class="flex flex-col items-center text-center gap-4 my-4">
          <img data-testid="title-logo" src="./brand/rackou-logo.png" alt="RackÓU" class="pixel-art w-60 h-auto" />
          <p class="text-xs text-[#9AA39C] max-w-[300px]">${this.tr('app.tagline')}</p>

          <button data-testid="title-play-btn" data-action="title-play" class="w-full py-3.5 rounded-lg bg-[#FCA835] text-[#041014] font-pixel text-base font-bold tracking-wide shadow-[0_4px_0_#9B6210] active:translate-y-0.5">
            ${done > 0 ? this.tr('title.continue') : this.tr('title.play')}
          </button>

          <div class="w-full space-y-2 pt-2">
            <button data-testid="title-mode-campanha" data-action="title-mode" data-mode="campanha" class="w-full rounded-lg border border-[#00E7FC]/40 bg-[#071A21] p-3 text-left flex items-center justify-between">
              <div>
                <div class="font-mono text-xs font-bold text-[#00E7FC]">${this.tr('title.modeCampanha')}</div>
                <div class="text-xs text-[#9AA39C]">${this.tr('title.modeCampanhaSub')}</div>
              </div>
              <span class="font-mono text-xs font-bold text-[#FDFDFD]">${done}/10</span>
            </button>

            <button data-testid="title-mode-plantao" data-action="title-mode" data-mode="plantao" class="w-full rounded-lg border border-[#FF7A1A]/40 bg-[#1B120C] p-3 text-left flex items-center justify-between">
              <div>
                <div class="font-mono text-xs font-bold text-[#FF7A1A]">${this.tr('title.modePlantao')}</div>
                <div class="text-xs text-[#9AA39C]">${this.tr('title.modePlantaoSub')}</div>
              </div>
              ${pxIcon('clock', 18, '#FF7A1A')}
            </button>

            <button data-testid="title-mode-sandbox" data-action="title-mode" data-mode="sandbox" class="w-full rounded-lg border border-[#A58CFF]/40 bg-[#121121] p-3 text-left flex items-center justify-between">
              <div>
                <div class="font-mono text-xs font-bold text-[#A58CFF]">${this.tr('title.modeSandbox')}</div>
                <div class="text-xs text-[#9AA39C]">${this.tr('title.modeSandboxSub')}</div>
              </div>
              ${sandboxOpen ? pxIcon('navRack', 18, '#3DFF86') : pxIcon('lock', 18, '#9AA39C')}
            </button>
          </div>
        </div>

        <div class="text-center font-mono text-xs text-[#9AA39C]">
          ${APP_CONFIG.appName} · ${APP_CONFIG.studioName} · ${APP_CONFIG.supportEmail}
        </div>
      </section>
    `;
  }

  private renderTopBar(): string {
    return `
      <header data-testid="topbar" class="shrink-0 flex items-center justify-between bg-[#090A09] border-b border-[#343A36] px-3 py-2.5">
        <button data-action="back-title" class="flex items-center gap-2 text-left">
          <img src="./brand/rackou-emblem.png" alt="RackÓU" class="pixel-art w-7 h-7" />
          <div>
            <div class="font-pixel text-sm font-bold leading-none text-[#FDFDFD]">${APP_CONFIG.appName}</div>
            <div class="font-mono text-xs text-[#00E7FC] leading-none mt-0.5">${this.save.entitlements.sysadminPro ? 'PRO' : getFormattedVersion()}</div>
          </div>
        </button>

        <div class="flex items-center gap-1.5">
          <span data-testid="hud-vault" class="px-2 py-1 rounded bg-[#181A19] border border-[#343A36] font-mono text-xs font-bold text-[#3DFF86]">
            ${this.money(this.save.vaultBalance)}
          </span>
          <button data-testid="topbar-audio-btn" data-action="toggle-topbar-audio" class="w-11 h-11 rounded bg-[#181A19] border border-[#343A36] flex items-center justify-center" aria-label="Audio">
            ${pxIcon(this.save.audio.musicEnabled ? 'musicOn' : 'musicOff', 16, this.save.audio.musicEnabled ? '#3DFF86' : '#9AA39C')}
          </button>
          <button data-testid="topbar-settings-btn" data-action="open-settings" class="w-11 h-11 rounded bg-[#181A19] border border-[#343A36] flex items-center justify-center" aria-label="Settings">
            ${pxIcon('gear', 16, '#ECEFE9')}
          </button>
        </div>
      </header>
    `;
  }

  private renderHub(): string {
    let body = '';
    if (this.ui.hubTab === 'missoes') body = this.renderSeasonMap();
    else if (this.ui.hubTab === 'rack') body = this.renderRackWorkspace();
    else if (this.ui.hubTab === 'cofre') body = this.renderVault();
    else body = this.renderMuseum();

    const tabs: { id: HubTab; icon: string; key: string }[] = [
      { id: 'missoes', icon: 'navMissoes', key: 'nav.missoes' },
      { id: 'rack', icon: 'navRack', key: 'nav.rack' },
      { id: 'cofre', icon: 'navCofre', key: 'nav.cofre' },
      { id: 'museu', icon: 'navMuseu', key: 'nav.museu' },
    ];

    return `
      ${this.renderTopBar()}
      <main class="flex-1 min-h-0 overflow-y-auto p-3 pb-4 space-y-3">
        ${this.ui.toastMessage ? `<div data-testid="toast-banner" class="rounded border border-[#00E7FC]/50 bg-[#071A21] px-3 py-2 font-mono text-xs text-[#00E7FC]">${escapeHtml(this.ui.toastMessage)}</div>` : ''}
        ${body}
      </main>
      <nav class="shrink-0 grid grid-cols-4 bg-[#090A09] border-t border-[#343A36] font-mono text-xs">
        ${tabs.map((tb) => {
          const active = this.ui.hubTab === tb.id;
          return `
            <button data-testid="nav-tab-${tb.id}" data-action="hub-tab" data-tab="${tb.id}"
              class="py-2.5 flex flex-col items-center gap-1 border-t-2 ${active ? 'border-[#FFB000] text-[#FFB000] font-bold bg-[#181A19]' : 'border-transparent text-[#9AA39C]'}">
              ${pxIcon(tb.icon, 18, active ? '#FFB000' : '#9AA39C')}
              <span>${this.tr(tb.key)}</span>
            </button>
          `;
        }).join('')}
      </nav>
    `;
  }

  private renderSeasonMap(): string {
    const done = getCompletedMissionCount(this.save);
    const totalBolts = getTotalBolts(this.save);
    const eraAccents: Record<number, string> = {
      1: '#FFB000', 2: '#A9B8C4', 3: '#5AA0FF', 4: '#BFE6FF', 5: '#19F0FF',
    };

    const erasHtml = [1, 2, 3, 4, 5].map((era) => {
      const list = MISSIONS.filter((m) => m.era === era);
      const col = eraAccents[era]!;
      return `
        <div class="space-y-2">
          <div class="flex items-center justify-between px-1 font-mono text-xs font-bold" style="color:${col}">
            <span>${this.tr(`map.era${era}`)}</span>
            <span>${this.tr(`map.tier.${list[0]!.tier}`)}</span>
          </div>
          <div class="space-y-2">
            ${list.map((m) => {
              const unlocked = isMissionUnlocked(this.save, m.id);
              const rec = this.save.missions[m.id];
              return `
                <button data-testid="mission-node-${m.id}" data-action="open-briefing" data-mission="${m.id}"
                  class="rack-card w-full p-3 text-left flex items-center justify-between gap-2 ${unlocked ? '' : 'opacity-50'}"
                  style="border-left: 4px solid ${unlocked ? col : '#343A36'}">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-mono text-xs font-bold text-[#FFB000]">${m.id}</span>
                      <span class="font-bold text-xs text-[#ECEFE9] truncate">${this.tr(m.titleKey)}</span>
                      ${m.isRescue ? `<span class="px-1.5 py-0.5 rounded bg-[#FF4A3D]/20 text-[#FF4A3D] font-mono text-xs">${this.tr('map.rescueBadge')}</span>` : ''}
                      ${m.isEraBoss ? `<span class="px-1.5 py-0.5 rounded bg-[#FFB000]/20 text-[#FFB000] font-mono text-xs">${this.tr('map.bossBadge')}</span>` : ''}
                    </div>
                    <div class="font-mono text-xs text-[#9AA39C] mt-1">
                      ${m.racks.map((r) => `${r.heightU}U`).join(' + ')} · ${this.money(m.budget)}
                    </div>
                  </div>
                  <div class="shrink-0 flex items-center gap-1.5 font-mono text-xs">
                    ${unlocked
                      ? (rec.completed
                        ? `<span class="px-2 py-1 rounded bg-[#FFB000] text-[#0E0F0E] font-bold">${rec.bestGrade ?? 'B'}</span><span class="text-[#FFD23F]">${rec.bestBolts}/5</span>`
                        : pxIcon('arrowRight', 16, col))
                      : pxIcon('lock', 16, '#9AA39C')}
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    return `
      <section data-testid="season-map" class="space-y-4">
        <div class="rack-card p-3 flex items-center justify-between font-mono text-xs">
          <div>
            <div class="font-bold text-[#FFB000]">${this.tr('map.header')}</div>
            <div class="text-[#9AA39C] mt-0.5">${this.tr('map.progress', { done })} · ${this.tr('map.boltsTotal', { bolts: totalBolts })}</div>
          </div>
          <button data-action="open-pro" class="px-2.5 py-1.5 rounded border border-[#FCA835] bg-[#1E1608] text-[#FCA835] font-bold">PRO</button>
        </div>
        ${erasHtml}
      </section>
    `;
  }

  private renderBriefing(): string {
    const m = getMission(this.ui.briefingMissionId);
    const effBudget = this.save.entitlements.sysadminPro ? Math.round(m.budget * 1.2) : m.budget;
    return `
      ${this.renderTopBar()}
      <section data-testid="briefing-screen" class="flex-1 overflow-y-auto p-4 space-y-3">
        <div class="flex items-center justify-between">
          <button data-action="hub-tab" data-tab="missoes" class="px-2.5 py-1 rounded border border-[#343A36] bg-[#181A19] font-mono text-xs">${this.tr('app.back')}</button>
          <span class="font-mono text-xs font-bold text-[#FFB000]">${m.id} · ${this.tr(`map.tier.${m.tier}`)}</span>
        </div>

        <div class="rack-card p-4 space-y-2">
          <div class="font-mono text-xs text-[#00E7FC]">${this.tr('briefing.client')}: ${this.tr(m.clientKey)}</div>
          <h1 class="font-pixel text-lg font-bold">${this.tr(m.titleKey)}</h1>
          <p class="text-xs text-[#DFE4DC] leading-relaxed">${this.tr(m.storyKey)}</p>
        </div>

        <div class="grid grid-cols-2 gap-2 font-mono text-xs">
          <div class="rack-card p-2.5">
            <div class="text-[#9AA39C]">${this.tr('briefing.rackSpec')}</div>
            <div class="font-bold text-[#ECEFE9] mt-0.5">${m.racks.map((r) => `${r.id}: ${r.heightU}U · ${r.ambientC}°C`).join(' + ')}</div>
          </div>
          <div class="rack-card p-2.5">
            <div class="text-[#9AA39C]">${this.tr('briefing.budget')}</div>
            <div class="font-bold text-[#FFB000] mt-0.5">${this.money(effBudget)} ${this.save.entitlements.sysadminPro ? '(+20%)' : ''} · +${this.money(m.baseReward)}</div>
          </div>
        </div>

        <div class="rack-card p-3 space-y-1.5">
          <div class="font-mono text-xs font-bold text-[#FFB000]">${this.tr('briefing.objectives')}</div>
          ${m.objectiveKeys.map((k) => `<div class="text-xs text-[#DFE4DC]">• ${this.tr(k)}</div>`).join('')}
        </div>

        <div class="rack-card p-3 space-y-1">
          <div class="font-mono text-xs font-bold text-[#FF7A1A]">${this.tr('briefing.stressPreview')}: ${this.tr(m.stressEvent.titleKey)}</div>
          <div class="text-xs text-[#9AA39C]">${this.tr(m.stressEvent.descKey)}</div>
        </div>

        <div class="space-y-2">
          <div class="font-mono text-xs font-bold text-[#9AA39C]">${this.tr('briefing.selectMode')}</div>
          <div class="grid grid-cols-3 gap-2 font-mono text-xs">
            ${(['zen', 'padrao', 'plantao'] as PlayMode[]).map((md) => {
              const active = this.ui.selectedMode === md;
              const titleKey = md === 'zen' ? 'briefing.modeZenTitle' : md === 'padrao' ? 'briefing.modePadraoTitle' : 'briefing.modePlantaoTitle';
              return `
                <button data-testid="mode-card-${md}" data-action="select-mode" data-mode="${md}"
                  class="p-2.5 rounded-lg border-2 text-center font-bold ${active ? 'border-[#FFB000] bg-[#FFB000]/15 text-[#FFB000]' : 'border-[#343A36] bg-[#181A19] text-[#9AA39C]'}">
                  ${this.tr(titleKey)}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <button data-testid="briefing-start-btn" data-action="start-briefed" class="w-full py-3.5 rounded-lg bg-[#FFB000] text-[#0E0F0E] font-pixel text-base font-bold shadow-[0_3px_0_#A06F00]">
          ${this.tr('briefing.startBtn')}
        </button>
      </section>
    `;
  }

  private renderRackWorkspace(): string {
    const evalSnap = this.getEval();
    const rack = this.session.mission.racks.find((r) => r.id === this.session.selectedRackId) ?? this.session.mission.racks[0]!;
    const layer = this.ui.rackLayer;
    const rackTemp = evalSnap.thermals[rack.id]!;
    const rackUnits = this.session.units.filter((u) => u.rackId === rack.id);

    // Map occupied slots for multi-U rendering
    const unitAtSlot = new Map<number, RackUnitInstance>();
    const coveredSlots = new Set<number>();
    for (const u of rackUnits) {
      const topU = u.startU + u.heightU - 1;
      unitAtSlot.set(topU, u);
      for (let k = u.startU; k < topU; k += 1) coveredSlots.add(k);
    }

    const slotsHtml: string[] = [];
    for (let u = rack.heightU; u >= 1; u -= 1) {
      if (coveredSlots.has(u)) continue;
      const inst = unitAtSlot.get(u);
      if (!inst) {
        slotsHtml.push(`
          <div data-testid="rack-slot-${rack.id}-U${u}" data-action="tap-empty-slot" data-rack="${rack.id}" data-u="${u}"
            class="h-11 rounded border border-dashed border-[#343A36] bg-[#0B0C0B]/85 px-2 flex items-center justify-between font-mono text-xs text-[#9AA39C] cursor-pointer">
            <span>U${u}</span>
            <span>${this.tr('rack.slotEmpty', { u })}</span>
            <span>+</span>
          </div>
        `);
        continue;
      }

      const part = getPart(inst.partId);
      const heightPx = Math.max(44, inst.heightU * 44 + (inst.heightU - 1) * 4);
      const isBack = layer === 'energia';
      const isAr = layer === 'ar';
      const isRebooting = this.ui.rebootingInstanceIds.has(inst.instanceId);
      const isBooting = this.ui.bootingInstanceIds.has(inst.instanceId);
      const visiblePorts = part.ports.filter((p) => (isBack ? p.side === 'back' : p.side === 'front'));

      let rowBg = isBack ? '#1D1813' : part.bodyColor;
      let rowFg = isBack ? '#ECEFE9' : part.textColor;
      if (isAr && this.ui.irHeatmapOn) {
        rowBg = part.heatC >= 20 ? '#5C1414' : part.heatC >= 10 ? '#5E380B' : part.coolingC > 0 ? '#0A3644' : '#182420';
        rowFg = '#FDFDFD';
      }

      const portsHtml = isAr
        ? `<div class="flex items-center gap-1.5 font-mono text-xs font-bold">
            ${[0, 1, 2].map(() => pxIcon('arrowRight', 14, part.coolingC > 0 ? '#00E7FC' : part.heatC >= 14 ? '#FF4A3D' : '#FFB000')).join('')}
            <span>${part.heatC > 0 ? `+${part.heatC}°` : `-${part.coolingC}°`}</span>
          </div>`
        : inst.partId === 'GUIDE_1U' && !isBack
          ? `<div class="flex items-center gap-1.5">
              ${[0, 1, 2].map((trackIdx) => {
                const used = this.session.cables.filter((c) => c.side === 'front').length > trackIdx;
                return `<span class="w-7 h-7 rounded-sm border-2 flex items-center justify-center" style="border-color:${used ? '#3DFF86' : '#B38CFF'}; background:${used ? '#0B2418' : '#0E0F0E'}">${used ? '<span class="w-2 h-2 bg-white"></span>' : ''}</span>`;
              }).join('')}
            </div>`
          : `<div class="flex flex-wrap items-center justify-end gap-1 max-w-[215px]">${visiblePorts.map((p) => {
              const isSel = this.ui.selectedPort?.instanceId === inst.instanceId && this.ui.selectedPort.portId === p.id;
              const connected = this.session.cables.some(
                (c) =>
                  (c.fromInstanceId === inst.instanceId && c.fromPortId === p.id) ||
                  (c.toInstanceId === inst.instanceId && c.toPortId === p.id),
              );
              const pBg = p.kind === 'liquid_in' || p.kind === 'liquid_out'
                ? (connected ? '#00E7FC' : '#082E3A')
                : isBack
                  ? (connected ? '#3DFF86' : '#262018')
                  : (connected ? '#FFB000' : '#FFD23F');
              const pFg = (isBack && !connected) || ((p.kind === 'liquid_in' || p.kind === 'liquid_out') && !connected) ? '#ECEFE9' : '#0E0F0E';
              return `
                <button data-action="tap-port" data-instance="${inst.instanceId}" data-port="${p.id}" data-port-id="${p.id}" data-port-kind="${p.kind}"
                  class="min-h-[44px] ${visiblePorts.length <= 3 ? 'min-w-[44px] px-2' : 'min-w-[32px] px-1.5'} py-1 rounded-sm border font-mono text-xs font-bold leading-none flex items-center justify-center ${isSel ? 'outline outline-2 outline-white' : ''}"
                  style="background:${pBg}; color:${pFg}; border-color:#090A09;">
                  ${escapeHtml(p.label)}
                </button>
              `;
            }).join('')}</div>`;

      // Provide testid on bottom-most startU slot AND top slot if multi-U for exact lookup
      const startAttr = `data-testid="rack-slot-${rack.id}-U${inst.startU}"`;

      slotsHtml.push(`
        <div ${startAttr} data-action="tap-unit" data-instance="${inst.instanceId}" data-part-id="${inst.partId}" data-frozen="${inst.frozen ? 'true' : 'false'}"
          class="rounded border px-2 py-1 flex items-center justify-between gap-2 cursor-pointer ${inst.frozen ? 'border-[#FF4A3D] outline outline-2 outline-[#FF4A3D]' : 'border-[#090A09]'}"
          style="min-height:${heightPx}px; background:${rowBg}; color:${rowFg}; ${isBack ? `border-left:4px solid ${part.bodyColor}` : ''}">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="px-1 py-0.5 rounded bg-black/50 font-mono text-xs font-bold text-white shrink-0">U${inst.startU}${inst.heightU > 1 ? `-${inst.startU + inst.heightU - 1}` : ''}</span>
            <span class="w-2.5 h-2.5 shrink-0 ${inst.frozen ? 'bg-[#FF4A3D] anim-blink-fast' : isRebooting || isBooting ? 'bg-[#FFB000] anim-blink-fast' : 'bg-[#3DFF86]'}"></span>
            <div class="min-w-0">
              <div class="font-mono text-xs font-bold truncate">${escapeHtml(part.shortLabel)}</div>
              ${inst.frozen ? `<div class="font-mono text-xs font-bold text-[#FF4A3D]">${this.tr('inspector.frozenBadge')}</div>` : ''}
              ${isRebooting ? `<div class="font-mono text-xs font-bold text-[#FFB000]">${this.tr('inspector.rebooting')}</div>` : ''}
            </div>
          </div>
          <div class="shrink-0">${portsHtml}</div>
        </div>
      `);
    }

    const effectivePwrState = this.ui.lastTestFailed ? 'FALHA' : evalSnap.pwrState;
    const pwrColor: Record<string, string> = {
      OFF: 'border-[#525D73] text-[#9AA39C]',
      PRONTO: 'border-[#FFB000] text-[#FFB000]',
      TESTANDO: 'border-[#3DFF86] text-[#3DFF86]',
      FALHA: 'border-[#FF4A3D] text-[#FF4A3D]',
    };

    return `
      <section data-testid="rack-workspace" class="space-y-2.5">
        <!-- Mission HUD -->
        <div class="grid grid-cols-4 gap-1.5 font-mono text-xs">
          <div class="rack-card p-1.5">
            <div class="text-[#9AA39C]">${this.tr('hud.budget')}</div>
            <div data-testid="hud-budget" class="font-bold text-[#FFB000] truncate">${this.session.isSandbox ? 'INF' : this.money(evalSnap.remainingBudget)}</div>
          </div>
          <div class="rack-card p-1.5">
            <div class="text-[#9AA39C]">${this.tr('hud.power')}</div>
            <div data-testid="hud-power" class="font-bold text-[#FFB000] truncate">${evalSnap.totalWatts}W</div>
          </div>
          <div class="rack-card p-1.5">
            <div class="text-[#9AA39C]">${this.tr('hud.temp')}</div>
            <div data-testid="hud-temp" class="font-bold ${evalSnap.maxTempC <= 50 ? 'text-[#3DFF86]' : evalSnap.maxTempC <= 60 ? 'text-[#FFB000]' : 'text-[#FF4A3D]'} truncate">${evalSnap.maxTempC}°C</div>
          </div>
          <div class="rack-card p-1.5">
            <div class="text-[#9AA39C]">${this.session.mode === 'plantao' ? this.tr('hud.timer') : this.tr('hud.hints')}</div>
            <div data-testid="hud-timer" class="font-bold text-[#FF7A1A] truncate">${this.session.mode === 'plantao' ? `${this.ui.plantaoSecondsLeft}s` : (this.session.mode === 'zen' ? 'ZEN' : `${this.session.freeHintsUsed}`)}</div>
          </div>
        </div>

        <!-- Dual-Rack Switcher (M7-M10 & Dual Sandbox) -->
        ${this.session.mission.racks.length > 1 ? `
          <div class="grid grid-cols-2 gap-1.5 font-mono text-xs font-bold">
            ${this.session.mission.racks.map((r) => `
              <button data-testid="rack-tab-${r.id}" data-action="switch-rack" data-rack="${r.id}"
                class="py-1.5 rounded border ${this.session.selectedRackId === r.id ? 'border-[#00E7FC] bg-[#071A21] text-[#00E7FC]' : 'border-[#343A36] bg-[#181A19] text-[#9AA39C]'}">
                ${escapeHtml(r.label)}
              </button>
            `).join('')}
          </div>
        ` : ''}

        <!-- 3 Layers + Shop/Cables Bar -->
        <div class="flex items-center gap-1.5 font-mono text-xs font-bold">
          <div class="grid grid-cols-3 gap-1 flex-1 rounded-lg bg-[#090A09] border border-[#343A36] p-1">
            ${(['rede', 'energia', 'ar'] as RackLayer[]).map((l) => `
              <button data-testid="layer-tab-${l}" data-action="switch-layer" data-layer="${l}"
                class="py-1.5 rounded ${layer === l ? 'bg-[#FFB000] text-[#0E0F0E]' : 'text-[#9AA39C]'}">
                ${this.tr(l === 'rede' ? 'hud.layerRede' : l === 'energia' ? 'hud.layerEnergia' : 'hud.layerAr')}
              </button>
            `).join('')}
          </div>
          <button data-testid="btn-open-shop" data-action="open-shop" class="px-2.5 py-2 rounded-lg bg-[#181A19] border border-[#343A36] text-[#FFB000] flex items-center gap-1">
            ${pxIcon('shop', 14, '#FFB000')}
            <span>${this.tr('rack.openShop')}</span>
          </button>
          <button data-testid="btn-open-cables" data-action="open-cables" class="px-2.5 py-2 rounded-lg bg-[#181A19] border border-[#343A36] text-[#2FD0C0] flex items-center gap-1">
            ${pxIcon('cable', 14, '#2FD0C0')}
            <span>${this.tr('rack.openCables')}</span>
          </button>
        </div>

        ${this.ui.diagnosticText ? `
          <div data-testid="diagnostic-banner" class="rounded-lg border p-2.5 font-mono text-xs ${this.ui.diagnosticSeverity === 'error' ? 'border-[#FF4A3D] bg-[#221010] text-[#FFD2CE]' : 'border-[#FFB000] bg-[#1F180A] text-[#FFE4A0]'}">
            ${escapeHtml(this.ui.diagnosticText)}
          </div>
        ` : ''}

        ${layer === 'ar' && (this.save.vaultUpgrades.thermal_camera ?? 0) > 0 ? `
          <button data-action="toggle-ir" class="w-full py-1.5 rounded border font-mono text-xs font-bold ${this.ui.irHeatmapOn ? 'border-[#00E7FC] bg-[#072028] text-[#00E7FC]' : 'border-[#343A36] bg-[#181A19] text-[#9AA39C]'}">
            ${this.tr('rack.irHeatmap')}: ${this.ui.irHeatmapOn ? 'ON' : 'OFF'}
          </button>
        ` : ''}

        <!-- RACK CHASSIS -->
        <div class="rounded-xl overflow-hidden border-2 ${layer === 'energia' ? 'border-[#A06F00]' : layer === 'ar' ? 'border-l-[#00E7FC] border-r-[#FF7A1A] border-y-[#343A36]' : 'border-[#3A413C]'}">
          <div class="h-2 rack-hazard-stripe"></div>
          <div id="rack-canvas-body" class="rack-perforated-bg relative p-2 space-y-1">
            <div class="flex items-center justify-between font-mono text-xs text-[#9AA39C] pb-1">
              <span>${escapeHtml(rack.label)} · ${layer === 'energia' ? this.tr('inspector.back') : this.tr('inspector.front')}</span>
              <span>${layer === 'ar' ? `${rack.ambientC}°C → ` : ''}${rackTemp.finalTempC}°C</span>
            </div>
            <div class="relative z-10 space-y-1">${slotsHtml.join('')}</div>
            <svg id="rack-cables-svg" class="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"></svg>
          </div>
        </div>

        <!-- Bottom Action Strip: Hints + Guide Status + 4-State PWR Button -->
        <div class="flex items-stretch gap-2">
          <div class="flex-1 rack-card p-2.5 flex flex-col justify-between gap-2 font-mono text-xs">
            <div class="flex items-center justify-between">
              <span class="${evalSnap.hasGuideOnAllRacks ? 'text-[#B38CFF] font-bold' : 'text-[#9AA39C]'}">
                ${evalSnap.hasGuideOnAllRacks ? this.tr('rack.guideStatus', { used: Math.min(3, this.session.cables.length) }) : this.tr('rack.noGuide')}
              </span>
              ${evalSnap.frontCrossings > 0 ? `<span class="text-[#FF4A3D] font-bold">${evalSnap.frontCrossings}X</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5">
              <button data-testid="btn-smart-hint" data-action="smart-hint" class="flex-1 py-1.5 rounded border border-[#FFB000]/50 bg-[#1B160B] text-[#FFB000] font-bold flex items-center justify-center gap-1">
                ${pxIcon('bulb', 13, '#FFB000')}
                <span>${this.tr('rack.smartHint')}</span>
              </button>
              ${!this.save.entitlements.sysadminPro ? `
                <button data-testid="btn-ad-hint" data-action="ad-hint" class="flex-1 py-1.5 rounded border border-[#00E7FC]/50 bg-[#071A21] text-[#00E7FC] font-bold flex items-center justify-center gap-1">
                  ${pxIcon('video', 13, '#00E7FC')}
                  <span>AD</span>
                </button>
              ` : ''}
              ${this.session.isSandbox ? `
                <button data-testid="rack-card-export-btn" data-action="export-rack-card" class="px-2 py-1.5 rounded border border-[#3DFF86]/50 bg-[#0A1E14] text-[#3DFF86] font-bold">
                  PNG
                </button>
              ` : ''}
            </div>
          </div>

          <button data-testid="pwr-button" data-pwr-state="${effectivePwrState}" data-action="pwr-test"
            class="w-[74px] rounded-xl border-2 bg-[#161920] flex flex-col items-center justify-center py-1.5 shrink-0 ${pwrColor[effectivePwrState]}">
            ${powerButtonIcon(effectivePwrState)}
            <span class="font-mono text-xs font-bold leading-none mt-1">${this.tr(`pwr.${effectivePwrState}.title`)}</span>
          </button>
        </div>

        ${this.ui.shopOpen ? this.renderShopDrawer(evalSnap) : ''}
        ${this.ui.cablesOpen ? this.renderCablesDrawer() : ''}
        ${this.ui.inspectedInstanceId ? this.renderUnitInspector() : ''}
        ${this.ui.stressOverlayOpen ? this.renderStressOverlay() : ''}
        ${this.ui.auditOpen && this.ui.auditResult ? this.renderContractAudit(this.ui.auditResult) : ''}
      </section>
    `;
  }

  private renderShopDrawer(evalSnap: EvaluationSnapshot): string {
    const allowed = this.session.isSandbox
      ? CATALOG_LIST
      : this.session.mission.allowedParts.map((id) => CATALOG[id]);
    const filtered = allowed.filter((p) => this.ui.shopFilter === 'all' || p.shopTab === this.ui.shopFilter);

    return `
      <div class="fixed inset-0 z-40 bg-black/75 flex items-end justify-center">
        <div data-testid="shop-drawer" class="w-full max-w-[430px] max-h-[80dvh] rounded-t-2xl border-t-2 border-[#FFB000] bg-[#121413] p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <div>
              <div class="font-mono text-sm font-bold text-[#FFB000]">${this.tr('shop.title')}</div>
              ${this.ui.targetSlot ? `<div class="font-mono text-xs text-[#00E7FC]">${this.tr('shop.targetSlot', { rack: this.ui.targetSlot.rackId, u: this.ui.targetSlot.startU })}</div>` : ''}
            </div>
            <button data-action="close-shop" class="px-2.5 py-1 rounded bg-[#181A19] border border-[#343A36] font-mono text-xs">${this.tr('app.close')}</button>
          </div>

          <div class="flex gap-1.5 font-mono text-xs font-bold">
            ${(['all', 'rede', 'energia', 'extras'] as ShopFilter[]).map((f) => `
              <button data-testid="shop-filter-${f}" data-action="shop-filter" data-filter="${f}"
                class="px-3 py-1.5 rounded ${this.ui.shopFilter === f ? 'bg-[#FFB000] text-[#0E0F0E]' : 'bg-[#181A19] text-[#9AA39C]'}">
                ${this.tr(f === 'all' ? 'shop.filterAll' : f === 'rede' ? 'shop.filterRede' : f === 'energia' ? 'shop.filterEnergia' : 'shop.filterExtras')}
              </button>
            `).join('')}
          </div>

          <div class="grid grid-cols-2 gap-2 overflow-y-auto pb-2">
            ${filtered.map((p) => {
              const price = getEffectivePartPrice(p.id, this.save);
              const canAfford = this.session.isSandbox || price <= evalSnap.remainingBudget;
              return `
                <div class="rack-card p-2.5 flex flex-col justify-between gap-2">
                  ${partThumbnailSvg(p.id, p.bodyColor, p.roleColor)}
                  <div class="font-mono text-xs">
                    <div class="font-bold text-[#ECEFE9] truncate">${this.tr(p.nameKey)}</div>
                    <div class="text-[#9AA39C]">${p.heightU}U · ${p.capacityW > 0 ? `${p.capacityW}W` : `${p.watts}W`} · ${p.coolingC > 0 ? `-${p.coolingC}°C` : `+${p.heatC}°C`}</div>
                  </div>
                  <button data-testid="shop-buy-${p.id}" data-action="shop-buy" data-part="${p.id}" ${!canAfford ? 'disabled' : ''}
                    class="w-full py-1.5 rounded font-mono text-xs font-bold ${canAfford ? 'bg-[#FFB000] text-[#0E0F0E]' : 'bg-[#242826] text-[#6B746E]'}">
                    ${this.tr('shop.buy')} · ${this.money(price)}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  private renderCablesDrawer(): string {
    const autoSnapUnlocked = (this.save.vaultUpgrades.auto_snap_pro ?? 0) > 0;
    return `
      <div class="fixed inset-0 z-40 bg-black/75 flex items-end justify-center">
        <div data-testid="cables-drawer" class="w-full max-w-[430px] max-h-[75dvh] rounded-t-2xl border-t-2 border-[#2FD0C0] bg-[#121413] p-4 flex flex-col gap-3 font-mono">
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold text-[#2FD0C0]">${this.tr('cables.title')}</span>
            <button data-action="close-cables" class="px-2.5 py-1 rounded bg-[#181A19] border border-[#343A36] text-xs">${this.tr('app.close')}</button>
          </div>
          <div class="flex gap-2 text-xs font-bold">
            <button data-testid="cables-clear-btn" data-action="clear-cables" class="flex-1 py-2 rounded border border-[#FF4A3D]/60 bg-[#221010] text-[#FF4A3D]">${this.tr('cables.clearAll')}</button>
            <button data-testid="cables-autosnap-btn" data-action="autosnap-cables" ${!autoSnapUnlocked ? 'disabled' : ''}
              class="flex-1 py-2 rounded border ${autoSnapUnlocked ? 'border-[#B38CFF] bg-[#1E1430] text-[#B38CFF]' : 'border-[#343A36] bg-[#181A19] text-[#6B746E]'}">
              ${this.tr('cables.autoSnap')}
            </button>
          </div>
          <div class="space-y-1.5 overflow-y-auto text-xs">
            ${this.session.cables.length === 0
              ? `<div class="text-[#9AA39C] py-4 text-center">${this.tr('cables.empty')}</div>`
              : this.session.cables.map((c) => {
                  const uA = this.session.units.find((u) => u.instanceId === c.fromInstanceId);
                  const uB = this.session.units.find((u) => u.instanceId === c.toInstanceId);
                  return `
                    <div class="flex items-center justify-between gap-2 rounded bg-[#0E0F0E] border border-[#343A36] p-2">
                      <span class="truncate">${uA ? `${uA.rackId} U${uA.startU} ${CATALOG[uA.partId].shortLabel}` : '?'} ↔ ${uB ? `${uB.rackId} U${uB.startU} ${CATALOG[uB.partId].shortLabel}` : '?'}</span>
                      <button data-action="unplug-cable" data-cable="${c.id}" class="px-2 py-1 rounded bg-[#221010] text-[#FF4A3D] font-bold shrink-0">${this.tr('cables.unplug')}</button>
                    </div>
                  `;
                }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  private renderUnitInspector(): string {
    const unit = this.session.units.find((u) => u.instanceId === this.ui.inspectedInstanceId);
    if (!unit) return '';
    const part = getPart(unit.partId);
    const cableCount = getUnitCableCount(this.session.cables, unit.instanceId);
    const canEject = cableCount === 0 && !unit.screwed;

    const frontPorts = part.ports.filter((p) => p.side === 'front').map((p) => p.label);
    const backPorts = part.ports.filter((p) => p.side === 'back').map((p) => p.label);

    return `
      <div class="fixed inset-0 z-40 bg-black/75 flex items-end justify-center">
        <div data-testid="unit-inspector" class="w-full max-w-[430px] rounded-t-2xl border-t-2 border-[#FFB000] bg-[#121413] p-4 space-y-3 font-mono">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-sm font-bold text-[#ECEFE9]">${this.tr('inspector.title')} · ${unit.rackId} U${unit.startU}</div>
              <div class="text-xs text-[#9AA39C]">${this.tr(part.nameKey)} (${part.isPassive ? `${this.tr('inspector.passive')} · 0W` : `${part.watts}W`} · ${part.coolingC > 0 ? `-${part.coolingC}°C` : `+${part.heatC}°C`})</div>
            </div>
            <button data-action="close-inspector" class="px-2.5 py-1 rounded bg-[#181A19] border border-[#343A36] text-xs">${this.tr('app.close')}</button>
          </div>

          <p class="font-sans text-xs text-[#DFE4DC]">${this.tr(part.descKey)}</p>

          <div class="rounded border border-[#343A36] bg-[#0E0F0E] p-2 space-y-1 text-xs">
            <div><span class="text-[#00E7FC] font-bold">${this.tr('inspector.front')}:</span> <span class="text-[#DFE4DC]">${frontPorts.length ? frontPorts.join(', ') : '-'}</span></div>
            <div><span class="text-[#FFB000] font-bold">${this.tr('inspector.back')}:</span> <span class="text-[#DFE4DC]">${backPorts.length ? backPorts.join(', ') : '-'}</span></div>
          </div>

          ${unit.clientOwned ? `<div class="text-xs text-[#FFB000]">${this.tr('inspector.clientOwned')}</div>` : ''}

          ${part.isPowerSource && !part.isUps ? `
            <button data-action="inspector-switch-line" class="w-full py-2 rounded border border-[#5AA0FF] bg-[#0F1B2B] text-[#5AA0FF] text-xs font-bold">
              ${this.tr('inspector.switchLine')}: ${unit.line === 'B' ? this.tr('inspector.lineB') : this.tr('inspector.lineA')}
            </button>
          ` : ''}

          <div class="flex flex-wrap gap-2 text-xs font-bold">
            ${unit.frozen ? `
              <button data-testid="inspector-reboot-btn" data-action="inspector-reboot" ${this.ui.rebootingInstanceIds.has(unit.instanceId) ? 'disabled' : ''}
                class="flex-1 py-2 rounded border border-[#FF4A3D] bg-[#FF4A3D] text-[#0E0F0E]">
                ${this.tr('inspector.reboot')}
              </button>
            ` : ''}

            <button data-testid="inspector-unscrew-btn" data-action="inspector-unscrew"
              class="flex-1 py-2 rounded border ${cableCount > 0 ? 'border-[#343A36] bg-[#181A19] text-[#9AA39C]' : 'border-[#FFB000] bg-[#1F180A] text-[#FFB000]'}">
              ${cableCount > 0 ? this.tr('inspector.lockedCables', { count: cableCount }) : unit.screwed ? this.tr('inspector.unscrew') : this.tr('inspector.screw')}
            </button>

            <button data-testid="inspector-eject-btn" data-action="inspector-eject" ${!canEject ? 'disabled' : ''}
              class="w-full py-2 rounded font-bold ${canEject ? 'bg-[#FF4A3D] text-white' : 'bg-[#1D201F] text-[#6B746E]'}">
              ${this.tr('inspector.eject')}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderStressOverlay(): string {
    const reqTaps = this.session.mission.stressEvent.requiredTaps ?? 8;
    const filledBlocks = Math.round((this.ui.stressProgressPct / 100) * 16);
    return `
      <div class="fixed inset-x-0 top-[62px] bottom-[62px] z-30 bg-black/80 flex items-center justify-center p-4">
        <div data-testid="stress-overlay" style="background:#0E1311" class="w-full max-w-[380px] rounded-xl border-2 border-[#3DFF86] p-4 space-y-3 font-mono">
          <div class="flex items-center justify-between text-xs font-bold">
            <span class="text-[#3DFF86]">${this.tr('stress.running')}</span>
            <span>${this.ui.stressProgressPct}%</span>
          </div>
          <div class="flex gap-1 h-2.5 w-full">
            ${Array.from({ length: 16 }, (_, i) => `<span class="flex-1 ${i < filledBlocks ? 'bg-[#3DFF86]' : 'bg-[#1E2522]'}"></span>`).join('')}
          </div>
          <p class="text-xs text-[#DFE4DC]">${escapeHtml(this.ui.stressLog)}</p>

          ${this.ui.stressCrisisActive === 'hotswap' ? `
            <button data-testid="crisis-hotswap-btn" data-action="crisis-hotswap" class="w-full py-3 rounded-lg bg-[#FF7A1A] text-[#0E0F0E] font-bold text-sm">
              ${this.tr('stress.hotswapBtn')}
            </button>
          ` : ''}

          ${this.ui.stressCrisisActive === 'pressure_valve' ? `
            <button data-testid="crisis-valve-btn" data-action="crisis-valve" class="w-full py-3 rounded-lg bg-[#00E7FC] text-[#041014] font-bold text-sm">
              ${this.tr('stress.valveBtn', { done: this.ui.stressValveTaps, total: reqTaps })}
            </button>
          ` : ''}

          ${this.ui.stressFailedMsg ? `
            <div class="rounded border border-[#FF4A3D] bg-[#221010] p-2.5 text-xs text-[#FFD2CE]">${escapeHtml(this.ui.stressFailedMsg)}</div>
            <button data-action="stress-retry" class="w-full py-2.5 rounded bg-[#FFB000] text-[#0E0F0E] font-bold text-xs">${this.tr('stress.retryBtn')}</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  private renderContractAudit(audit: AuditResult): string {
    return `
      <div class="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
        <div data-testid="contract-audit" style="background:#121514" class="w-full max-w-[390px] rounded-2xl border-2 border-[#3DFF86] p-4 space-y-3 font-mono max-h-[90dvh] overflow-y-auto">
          <div class="rounded-lg border border-[#3DFF86] bg-[#0B1D14] p-2.5 space-y-1.5">
            <div class="flex items-center justify-between text-xs font-bold">
              <span class="text-[#3DFF86]">${this.tr('audit.passedBanner')}</span>
              <span data-testid="audit-grade" class="px-2 py-0.5 rounded bg-[#FFB000] text-[#0E0F0E]">${audit.grade}</span>
            </div>
            <div class="flex gap-1 h-2.5 w-full">
              ${Array.from({ length: 16 }, () => `<span class="flex-1 bg-[#3DFF86]"></span>`).join('')}
            </div>
          </div>

          <div class="text-center space-y-1.5 py-1">
            <div data-testid="golden-bolts-count" class="text-xs font-bold text-[#FFD23F]">
              ${this.tr('audit.boltsHeader', { bolts: this.ui.auditLitBolts })}
            </div>
            <div class="flex items-center justify-center gap-2">
              ${[0, 1, 2, 3, 4].map((i) => `<span class="${i < this.ui.auditLitBolts ? 'anim-bolt-pop' : ''}">${pxIcon(i < this.ui.auditLitBolts ? 'goldBolt' : 'emptyBolt', 32)}</span>`).join('')}
            </div>
          </div>

          <div class="space-y-1.5 text-xs">
            ${audit.criteria.slice(0, this.ui.auditVisibleCriteria).map((c) => `
              <div class="flex items-center justify-between gap-2 ${c.passed ? 'text-[#ECEFE9]' : 'text-[#6B746E]'}">
                <span class="flex items-center gap-1.5">${pxIcon(c.passed ? 'goldBolt' : 'emptyBolt', 14)}<span>${this.tr(c.labelKey, c.params)}</span></span>
                <span>${c.passed ? '+1' : '0'}</span>
              </div>
            `).join('')}
            ${audit.hintPenalty > 0 && this.ui.auditRevealDone ? `<div class="text-[#FF7A1A]">${this.tr('audit.hintPenalty', { count: this.session.freeHintsUsed })}</div>` : ''}
          </div>

          <div class="rounded bg-[#0E0F0E] border border-[#343A36] p-2.5 space-y-1 text-xs">
            <div class="flex justify-between text-[#9AA39C]"><span>${this.tr('audit.payoutBase')}</span><span>${this.money(audit.baseReward)}</span></div>
            <div class="flex justify-between text-[#9AA39C]"><span>${this.tr('audit.payoutSaved')}</span><span>+${this.money(audit.budgetSaved)}</span></div>
            <div class="flex justify-between text-[#9AA39C]"><span>${this.tr('audit.payoutBolts', { bolts: audit.finalBolts })}</span><span>+${this.money(audit.boltBonus)}</span></div>
            <div class="flex justify-between pt-1 border-t border-[#343A36] font-bold text-[#3DFF86]">
              <span>${this.tr('audit.payoutTotal')}</span>
              <span data-testid="audit-payout">${this.money(audit.totalPayout)}</span>
            </div>
          </div>

          <div class="space-y-2">
            ${audit.canDoubleWithAd ? `
              <button data-testid="audit-2x-ad-btn" data-action="audit-2x-ad" class="w-full py-2.5 rounded-lg border border-[#00E7FC] bg-[#071A21] text-[#00E7FC] font-bold text-xs">
                ${this.tr('audit.doubleAdBtn')}
              </button>
            ` : ''}
            <button data-testid="audit-next-mission-btn" data-action="audit-next" class="w-full py-3 rounded-lg bg-[#FFB000] text-[#0E0F0E] font-bold text-sm">
              ${this.tr('audit.nextMission')}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderVault(): string {
    const decorTier = this.save.vaultUpgrades.office_decor ?? 0;
    return `
      <section data-testid="vault-screen" class="space-y-3">
        <div class="rack-card p-3 space-y-2">
          <div class="flex items-center justify-between font-mono text-xs">
            <span class="font-bold text-[#FFB000]">${this.tr('vault.roomTitle')}</span>
            <span class="text-[#3DFF86] font-bold">${this.money(this.save.vaultBalance)}</span>
          </div>
          ${officeDecorSceneSvg(decorTier)}
        </div>

        <div class="space-y-2">
          ${VAULT_UPGRADES.map((up) => {
            const cur = this.save.vaultUpgrades[up.id] ?? 0;
            const nextPrice = getNextVaultUpgradePrice(up.id, cur);
            const canBuy = nextPrice !== null && this.save.vaultBalance >= nextPrice;
            return `
              <article class="rack-card p-3 flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="font-mono text-xs font-bold text-[#ECEFE9]">${this.tr(up.nameKey)} ${up.maxTier > 1 ? `(${cur}/${up.maxTier})` : ''}</div>
                  <div class="text-xs text-[#9AA39C] mt-0.5">${this.tr(up.effectKey)}</div>
                </div>
                <button data-testid="vault-buy-${up.id}" data-action="vault-buy" data-upgrade="${up.id}" ${!canBuy ? 'disabled' : ''}
                  class="px-3 py-2 rounded font-mono text-xs font-bold shrink-0 ${nextPrice === null ? 'bg-[#0B1E14] text-[#3DFF86] border border-[#3DFF86]' : canBuy ? 'bg-[#FFB000] text-[#0E0F0E]' : 'bg-[#222624] text-[#6B746E]'}">
                  ${nextPrice === null ? this.tr('vault.owned') : this.money(nextPrice)}
                </button>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  private renderMuseum(): string {
    const mtab = this.ui.museumTab;
    return `
      <section data-testid="museum-screen" class="space-y-3">
        <div class="grid grid-cols-3 gap-1 rounded-lg bg-[#090A09] border border-[#343A36] p-1 font-mono text-xs font-bold">
          <button data-testid="museum-tab-pecas" data-action="museum-tab" data-mtab="pecas" class="py-1.5 rounded ${mtab === 'pecas' ? 'bg-[#FFB000] text-[#0E0F0E]' : 'text-[#9AA39C]'}">${this.tr('museum.tabPecas')}</button>
          <button data-testid="museum-tab-conquistas" data-action="museum-tab" data-mtab="conquistas" class="py-1.5 rounded ${mtab === 'conquistas' ? 'bg-[#FFB000] text-[#0E0F0E]' : 'text-[#9AA39C]'}">${this.tr('museum.tabConquistas')}</button>
          <button data-testid="museum-tab-cartao" data-action="museum-tab" data-mtab="cartao" class="py-1.5 rounded ${mtab === 'cartao' ? 'bg-[#FFB000] text-[#0E0F0E]' : 'text-[#9AA39C]'}">${this.tr('museum.tabCartao')}</button>
        </div>

        ${mtab === 'pecas' ? `
          <div class="text-xs font-mono text-[#9AA39C]">${this.tr('museum.unlockedCount', { done: this.save.unlockedRelics.length })} · ${this.tr('museum.cosmeticBadge')}</div>
          <div class="grid grid-cols-2 gap-2">
            ${MUSEUM_RELICS.map((r) => {
              const unlocked = this.save.unlockedRelics.includes(r.id);
              return `
                <div class="rack-card p-2.5 space-y-1 ${unlocked ? '' : 'opacity-55'}">
                  <div class="flex items-center justify-between font-mono text-xs">
                    <span style="color:${r.accentColor}">${r.year}</span>
                    ${unlocked ? pxIcon('trophy', 14, r.accentColor) : pxIcon('lock', 14, '#9AA39C')}
                  </div>
                  <div class="font-mono text-xs font-bold">${unlocked ? this.tr(r.nameKey) : this.tr('museum.lockedRelic')}</div>
                  <div class="text-xs text-[#9AA39C]">${unlocked ? this.tr(r.loreKey) : this.tr(r.unlockHintKey)}</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : mtab === 'conquistas' ? `
          <div class="rack-card p-3 font-mono text-xs space-y-2">
            <div class="flex justify-between"><span class="text-[#FFB000] font-bold">${this.tr('museum.streakTitle')}</span><span>${this.tr('museum.streakDays', { days: this.save.streak.currentDays })}</span></div>
            <div class="grid grid-cols-7 gap-1">
              ${this.save.streak.weekHistory.map((st, idx) => `<div class="py-1 text-center rounded ${st === 'done' ? 'bg-[#3DFF86] text-[#0E0F0E] font-bold' : 'bg-[#0E0F0E] text-[#9AA39C]'}">D${idx + 1}</div>`).join('')}
            </div>
          </div>
          <div class="space-y-2">
            ${ACHIEVEMENTS.map((a) => {
              const st = this.save.achievements[a.id] ?? { progress: 0, unlocked: false };
              return `
                <div class="rack-card p-3 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-mono text-xs font-bold ${st.unlocked ? 'text-[#3DFF86]' : 'text-[#ECEFE9]'}">${this.tr(a.nameKey)}</div>
                    <div class="text-xs text-[#9AA39C]">${this.tr(a.descKey)}</div>
                  </div>
                  <span class="font-mono text-xs font-bold text-[#FFD23F]">${st.progress}/${a.target}</span>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="rack-card p-3 space-y-3 text-center">
            <div class="font-mono text-xs font-bold text-[#00E7FC]">${this.tr('museum.cardTitle')}</div>
            <p class="text-xs text-[#9AA39C]">${this.tr('museum.cardDesc')}</p>
            <canvas id="museum-rack-card-canvas" class="mx-auto w-56 rounded-lg border border-[#343A36]"></canvas>
            <button data-testid="rack-card-export-btn" data-action="export-rack-card" class="w-full py-2.5 rounded-lg bg-[#00E7FC] text-[#041014] font-mono text-xs font-bold flex items-center justify-center gap-2">
              ${pxIcon('download', 15, '#041014')}
              <span>${this.tr('museum.exportCardBtn')}</span>
            </button>
          </div>
        `}
      </section>
    `;
  }

  private renderSandbox(): string {
    const unlocked = isSandboxUnlocked(this.save);
    if (unlocked && !this.session.isSandbox) {
      this.session = createMissionSession(
        createSandboxMission(this.ui.sandboxHeightU, this.ui.sandboxDualRack),
        'zen',
        true,
      );
    }
    return `
      ${this.renderTopBar()}
      <section data-testid="sandbox-screen" class="flex-1 overflow-y-auto p-3 space-y-3">
        <button data-action="back-title" class="px-2.5 py-1 rounded border border-[#343A36] bg-[#181A19] font-mono text-xs">${this.tr('app.back')}</button>
        <div class="rack-card p-3 space-y-2.5">
          <h1 class="font-pixel text-base font-bold text-[#A58CFF]">${this.tr('sandbox.title')}</h1>
          ${unlocked ? `
            <div class="space-y-2 font-mono text-xs">
              <div class="text-[#9AA39C]">${this.tr('sandbox.heightLabel')}</div>
              <div class="grid grid-cols-5 gap-1.5">
                ${[6, 12, 18, 24, 26].map((h) => `
                  <button data-action="sandbox-height" data-height="${h}" class="py-2 rounded border font-bold ${this.ui.sandboxHeightU === h ? 'border-[#A58CFF] bg-[#A58CFF]/20 text-[#A58CFF]' : 'border-[#343A36] bg-[#0E0F0E] text-[#9AA39C]'}">${h}U</button>
                `).join('')}
              </div>
              <button data-action="sandbox-dual" class="w-full py-2 rounded border font-bold ${this.ui.sandboxDualRack ? 'border-[#00E7FC] bg-[#071A21] text-[#00E7FC]' : 'border-[#343A36] bg-[#0E0F0E] text-[#9AA39C]'}">
                ${this.tr('sandbox.dualRackToggle')}: ${this.ui.sandboxDualRack ? 'ON' : 'OFF'}
              </button>
            </div>
          ` : `
            <div data-testid="sandbox-locked-banner" class="space-y-2">
              <div class="font-mono text-xs font-bold text-[#FFB000]">${this.tr('sandbox.lockedTitle')}</div>
              <p class="text-xs text-[#9AA39C]">${this.tr('sandbox.lockedDesc')}</p>
              <button data-action="open-pro" class="w-full py-2.5 rounded-lg bg-[#FCA835] text-[#041014] font-mono text-xs font-bold">${this.tr('title.proBtn')}</button>
            </div>
          `}
        </div>
        ${unlocked ? this.renderRackWorkspace() : ''}
      </section>
    `;
  }

  private renderProStore(): string {
    const skus = APP_CONFIG.billing.skus;
    const isEn = this.save.locale === 'en-US';
    const cards: { sku: SkuId; owned: boolean; nameKey: string; descKey: string; price: string }[] = [
      { sku: 'rackou_sysadmin_pro', owned: this.save.entitlements.sysadminPro, nameKey: 'pro.sysadminPro.name', descKey: 'pro.sysadminPro.desc', price: isEn ? skus.sysadminPro.priceUSD : skus.sysadminPro.priceBRL },
      { sku: 'rackou_pack_cables_neon', owned: this.save.entitlements.cablesNeon, nameKey: 'pro.cablesNeon.name', descKey: 'pro.cablesNeon.desc', price: isEn ? skus.cablesNeon.priceUSD : skus.cablesNeon.priceBRL },
      { sku: 'rackou_theme_retro', owned: this.save.entitlements.themeRetro, nameKey: 'pro.themeRetro.name', descKey: 'pro.themeRetro.desc', price: isEn ? skus.themeRetro.priceUSD : skus.themeRetro.priceBRL },
    ];

    return `
      ${this.renderTopBar()}
      <section data-testid="pro-store-screen" class="flex-1 p-4 space-y-3">
        <button data-action="back-title" class="px-2.5 py-1 rounded border border-[#343A36] bg-[#181A19] font-mono text-xs">${this.tr('app.back')}</button>
        <div class="rack-card p-3 border-[#FCA835]/60">
          <div class="font-pixel text-base font-bold text-[#FCA835]">${this.tr('pro.title')}</div>
          <div class="font-mono text-xs text-[#3DFF86] mt-1">${this.tr('pro.ethicsBanner')}</div>
        </div>
        ${cards.map((c) => `
          <div class="rack-card p-3 space-y-2">
            <div class="font-mono text-xs font-bold text-[#ECEFE9]">${this.tr(c.nameKey)}</div>
            <p class="text-xs text-[#9AA39C]">${this.tr(c.descKey)}</p>
            <button data-testid="iap-buy-${c.sku}" data-action="iap-buy" data-sku="${c.sku}" ${c.owned ? 'disabled' : ''}
              class="w-full py-2.5 rounded-lg font-mono text-xs font-bold ${c.owned ? 'bg-[#0B1E14] text-[#3DFF86] border border-[#3DFF86]' : 'bg-[#FCA835] text-[#041014]'}">
              ${c.owned ? this.tr('pro.owned') : this.tr('pro.buy', { price: c.price })}
            </button>
          </div>
        `).join('')}
        <button data-testid="iap-restore-btn" data-action="iap-restore" class="w-full py-2.5 rounded-lg border border-[#343A36] bg-[#181A19] font-mono text-xs font-bold text-[#00E7FC]">
          ${this.tr('pro.restore')}
        </button>
      </section>
    `;
  }

  private renderSettingsModal(): string {
    return `
      <div class="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
        <div data-testid="settings-modal" class="w-full max-w-[390px] max-h-[88dvh] overflow-y-auto rounded-2xl border-2 border-[#00E7FC] bg-[#0B1419] p-4 space-y-4 font-mono">
          <div class="flex items-center justify-between pb-2 border-b border-[#253540]">
            <span class="text-sm font-bold text-[#00E7FC]">${APP_CONFIG.appName} · ${this.tr('settings.title')}</span>
            <button data-action="close-settings" class="px-2.5 py-1 rounded bg-[#15242D] text-xs">${this.tr('app.close')}</button>
          </div>

          <!-- Game Details & Version -->
          <div class="rounded-lg border border-[#253540] bg-[#071015] p-3 space-y-1 text-xs">
            <div class="font-bold text-[#FCA835]">${this.tr('settings.gameDetails')}</div>
            <div class="flex justify-between"><span class="text-[#9AA39C]">${this.tr('settings.versionLabel')}</span><span data-testid="settings-version">${getFormattedVersion()}</span></div>
            <div class="flex justify-between"><span class="text-[#9AA39C]">${this.tr('settings.studioLabel')}</span><span data-testid="settings-studio">${APP_CONFIG.studioName}</span></div>
            <div class="flex justify-between"><span class="text-[#9AA39C]">${this.tr('settings.packageLabel')}</span><span>${APP_CONFIG.packageId}</span></div>
            <div class="flex justify-between"><span class="text-[#9AA39C]">${this.tr('settings.supportLabel')}</span><span>${APP_CONFIG.supportEmail}</span></div>
          </div>

          <!-- Language -->
          <div class="space-y-1.5 text-xs">
            <div class="text-[#9AA39C] font-bold">${this.tr('settings.languageLabel')}</div>
            <div class="grid grid-cols-2 gap-2">
              <button data-testid="settings-lang-pt" data-action="set-lang" data-lang="pt" class="py-2 rounded border-2 font-bold ${this.save.locale === 'pt-BR' ? 'border-[#FFB000] bg-[#FFB000]/15 text-[#FFB000]' : 'border-[#253540] text-[#9AA39C]'}">${this.tr('settings.langPt')}</button>
              <button data-testid="settings-lang-en" data-action="set-lang" data-lang="en" class="py-2 rounded border-2 font-bold ${this.save.locale === 'en-US' ? 'border-[#FFB000] bg-[#FFB000]/15 text-[#FFB000]' : 'border-[#253540] text-[#9AA39C]'}">${this.tr('settings.langEn')}</button>
            </div>
          </div>

          <!-- Audio -->
          <div class="space-y-1.5 text-xs">
            <div class="text-[#9AA39C] font-bold">${this.tr('settings.audioLabel')}</div>
            <div class="grid grid-cols-2 gap-2">
              <button data-testid="settings-music-toggle" data-action="toggle-music" aria-pressed="${this.save.audio.musicEnabled ? 'true' : 'false'}" class="py-2 rounded border-2 font-bold ${this.save.audio.musicEnabled ? 'border-[#3DFF86] text-[#3DFF86]' : 'border-[#253540] text-[#9AA39C]'}">${this.tr('settings.music')}</button>
              <button data-testid="settings-sfx-toggle" data-action="toggle-sfx" aria-pressed="${this.save.audio.sfxEnabled ? 'true' : 'false'}" class="py-2 rounded border-2 font-bold ${this.save.audio.sfxEnabled ? 'border-[#00E7FC] text-[#00E7FC]' : 'border-[#253540] text-[#9AA39C]'}">${this.tr('settings.sfx')}</button>
            </div>
          </div>

          <!-- Visual Filters -->
          <div class="space-y-1.5 text-xs">
            <div class="text-[#9AA39C] font-bold">${this.tr('settings.visualFilter')}</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button data-testid="settings-filter-none" data-action="set-filter" data-filter="none" class="py-1.5 rounded border font-bold ${this.save.visualFilter === 'none' ? 'border-[#FFB000] text-[#FFB000]' : 'border-[#253540] text-[#9AA39C]'}">${this.tr('settings.filterNone')}</button>
              <button data-testid="settings-filter-crt" data-action="set-filter" data-filter="crt" ${!this.save.entitlements.themeRetro && !this.save.entitlements.sysadminPro ? 'disabled' : ''} class="py-1.5 rounded border font-bold ${this.save.visualFilter === 'crt' ? 'border-[#FFB000] text-[#FFB000]' : 'border-[#253540] text-[#9AA39C]'} disabled:opacity-45">${this.tr('settings.filterCrt')}</button>
              <button data-testid="settings-filter-amber" data-action="set-filter" data-filter="amber" ${!this.save.entitlements.themeRetro && !this.save.entitlements.sysadminPro ? 'disabled' : ''} class="py-1.5 rounded border font-bold ${this.save.visualFilter === 'amber' ? 'border-[#FFB000] text-[#FFB000]' : 'border-[#253540] text-[#9AA39C]'} disabled:opacity-45">${this.tr('settings.filterAmber')}</button>
            </div>
          </div>

          <!-- Legal & UMP -->
          <div class="space-y-1.5 text-xs">
            <div class="text-[#9AA39C] font-bold">${this.tr('settings.legalSection')}</div>
            <button data-testid="settings-tos-btn" data-action="open-legal" data-doc="tos" class="w-full py-2 rounded border border-[#253540] bg-[#071015] text-left px-3">${this.tr('settings.tosBtn')}</button>
            <button data-testid="settings-privacy-btn" data-action="open-legal" data-doc="privacy" class="w-full py-2 rounded border border-[#253540] bg-[#071015] text-left px-3">${this.tr('settings.privacyBtn')}</button>
            <button data-testid="settings-ump-btn" data-action="trigger-ump" class="w-full py-2 rounded border border-[#253540] bg-[#071015] text-left px-3">${this.tr('settings.umpBtn')}</button>
          </div>

          <!-- Local Backup & Restore -->
          <div class="space-y-1.5 text-xs">
            <div class="text-[#9AA39C] font-bold">${this.tr('settings.dataSection')}</div>
            <button data-testid="settings-restore-btn" data-action="iap-restore" class="w-full py-2 rounded border border-[#00E7FC]/40 bg-[#071A21] text-[#00E7FC] font-bold">${this.tr('settings.restoreBtn')}</button>
            <div class="grid grid-cols-2 gap-2">
              <button data-testid="settings-export-save-btn" data-action="export-save" class="py-2 rounded border border-[#253540] bg-[#071015] font-bold">${this.tr('settings.exportSaveBtn')}</button>
              <label class="py-2 rounded border border-[#253540] bg-[#071015] font-bold text-center cursor-pointer">
                <span>${this.tr('settings.importSaveBtn')}</span>
                <input data-testid="settings-import-save-input" type="file" accept="application/json,.json" class="hidden" />
              </label>
            </div>
            <button data-testid="settings-reset-btn" data-action="reset-campaign" class="w-full py-2 rounded border border-[#FF4A3D]/50 bg-[#221010] text-[#FF4A3D] font-bold">${this.tr('settings.resetCampaignBtn')}</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderResetConfirmModal(): string {
    const isEn = this.save.locale === 'en-US';
    return `
      <div class="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
        <div data-testid="reset-confirm-modal" class="w-full max-w-[360px] rounded-2xl border-2 border-[#FF4A3D] bg-[#160D0D] p-4 space-y-4 font-mono">
          <div class="text-sm font-bold text-[#FF4A3D]">${this.tr('settings.resetCampaignBtn')}</div>
          <p class="text-xs text-[#DFE4DC] leading-relaxed">${escapeHtml(this.tr('settings.resetConfirm'))}</p>
          <div class="grid grid-cols-2 gap-2 text-xs font-bold">
            <button data-testid="reset-cancel-btn" data-action="reset-campaign-cancel" class="min-h-[44px] py-2 rounded border border-[#343A36] bg-[#181A19] text-[#ECEFE9]">
              ${isEn ? 'Cancel' : 'Cancelar'}
            </button>
            <button data-testid="reset-confirm-btn" data-action="reset-campaign-confirm" class="min-h-[44px] py-2 rounded bg-[#FF4A3D] text-white">
              ${isEn ? 'Confirm Reset' : 'Confirmar'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderLegalModal(): string {
    const isPrivacy = this.ui.legalDoc === 'privacy';
    const title = this.tr(isPrivacy ? 'legal.privacy.title' : 'legal.tos.title');
    const notice = this.tr(isPrivacy ? 'legal.privacy.draftNotice' : 'legal.tos.draftNotice');
    const body = this.tr(isPrivacy ? 'legal.privacy.body' : 'legal.tos.body');
    return `
      <div class="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
        <div data-testid="legal-modal" class="w-full max-w-[390px] max-h-[85dvh] flex flex-col rounded-2xl border-2 border-[#FCA835] bg-[#0B1217] p-4 gap-3">
          <div class="flex items-center justify-between">
            <h2 class="font-mono text-sm font-bold text-[#FCA835]">${escapeHtml(title)}</h2>
            <button data-testid="legal-modal-close" data-action="close-legal" class="px-2.5 py-1 rounded bg-[#18242C] font-mono text-xs">${this.tr('app.close')}</button>
          </div>
          <div class="rounded border border-[#FCA835]/40 bg-[#1B150A] p-2 text-xs text-[#FFE0A6]">${escapeHtml(notice)}</div>
          <div class="flex-1 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#DFE4DC] pr-1">${escapeHtml(body)}</div>
        </div>
      </div>
    `;
  }

  private drawCablesSvg(): void {
    const svg = this.root.querySelector<SVGSVGElement>('#rack-cables-svg');
    const container = this.root.querySelector<HTMLElement>('#rack-canvas-body');
    if (!svg || !container) return;

    const side: PortSide | null = this.ui.rackLayer === 'energia' ? 'back' : this.ui.rackLayer === 'rede' ? 'front' : null;
    if (!side) {
      svg.innerHTML = '';
      return;
    }

    const cRect = container.getBoundingClientRect();
    const rackId = this.session.selectedRackId;
    const hasGuide = this.session.units.some((u) => u.rackId === rackId && u.partId === 'GUIDE_1U');
    const visible = this.session.cables.filter((c) => c.side === side);

    const paths: string[] = [];
    visible.forEach((c, idx) => {
      const elA = container.querySelector<HTMLElement>(`[data-instance="${c.fromInstanceId}"][data-port="${c.fromPortId}"]`);
      const elB = container.querySelector<HTMLElement>(`[data-instance="${c.toInstanceId}"][data-port="${c.toPortId}"]`);
      if (!elA || !elB) return;

      const rA = elA.getBoundingClientRect();
      const rB = elB.getBoundingClientRect();
      const x1 = Math.round(rA.left + rA.width / 2 - cRect.left);
      const y1 = Math.round(rA.top + rA.height / 2 - cRect.top);
      const x2 = Math.round(rB.left + rB.width / 2 - cRect.left);
      const y2 = Math.round(rB.top + rB.height / 2 - cRect.top);

      let d = '';
      if (side === 'front' && hasGuide) {
        const edgeX = Math.round(cRect.width - 8 - (idx % 4) * 4);
        d = `M ${x1} ${y1} L ${edgeX} ${y1} L ${edgeX} ${y2} L ${x2} ${y2}`;
      } else {
        const mx = Math.round((x1 + x2) / 2 + (idx % 2 === 0 ? -18 : 18));
        const my = Math.round((y1 + y2) / 2 + 8);
        d = `M ${x1} ${y1} Q ${mx} ${my}, ${x2} ${y2}`;
      }

      const stroke = c.color ?? '#FFB000';
      paths.push(`
        <path d="${d}" fill="none" stroke="rgba(0,0,0,0.75)" stroke-width="6" stroke-linecap="round" />
        <path d="${d}" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round" />
        <rect x="${x1 - 3}" y="${y1 - 3}" width="6" height="6" fill="#FFFFFF" stroke="#0E0F0E" stroke-width="1" />
        <rect x="${x2 - 3}" y="${y2 - 3}" width="6" height="6" fill="#FFFFFF" stroke="#0E0F0E" stroke-width="1" />
      `);
    });

    svg.innerHTML = paths.join('');
  }
}
