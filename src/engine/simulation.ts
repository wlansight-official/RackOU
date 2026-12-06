import { CATALOG, getPart } from '../data/catalog';
import type {
  AuditCriterion,
  AuditResult,
  CableKind,
  CableLink,
  DiagnosticIssue,
  GradeLetter,
  MissionRackConfig,
  MissionSpec,
  PartId,
  PlayMode,
  PortKind,
  PortSide,
  PortSpec,
  PowerButtonState,
  PowerLine,
  RackId,
  RackUnitInstance,
  SaveData,
} from '../data/types';

export interface RackSessionState {
  mission: MissionSpec;
  mode: PlayMode;
  isSandbox: boolean;
  units: RackUnitInstance[];
  cables: CableLink[];
  freeHintsUsed: number;
  adHintsUsed: number;
  selectedRackId: RackId;
  testingActive: boolean;
  stressExtraHeatC: number;
  stressExtraWatts: number;
  phaseATrippedRack: RackId | null;
  blackoutActive: boolean;
}

export interface RackThermalSummary {
  rackId: RackId;
  intakeC: number;
  rawHeatC: number;
  airCoolingC: number;
  liquidCoolingC: number;
  looseCablePenaltyC: number;
  stressExtraHeatC: number;
  finalTempC: number;
  status: 'ideal' | 'operational' | 'throttling' | 'shutdown';
  unitHeats: { instanceId: string; partId: PartId; startU: number; deltaC: number }[];
}

export interface RackPowerSummary {
  rackId: RackId;
  totalWatts: number;
  pduCapacityW: number;
  upsCapacityW: number;
  lineAWatts: number;
  lineBWatts: number;
  unpoweredInstanceIds: string[];
  overloadedPdus: string[];
  upsUnprotectedIds: string[];
  redundantMissingIds: string[];
  balancedOk: boolean;
}

export interface EvaluationSnapshot {
  spentBudget: number;
  effectiveBudget: number;
  baseBudget: number;
  remainingBudget: number;
  budgetExceeded: boolean;
  thermals: Record<RackId, RackThermalSummary>;
  maxTempC: number;
  powers: Record<RackId, RackPowerSummary>;
  totalWatts: number;
  totalPduCapacityW: number;
  frontCrossings: number;
  hasGuideOnAllRacks: boolean;
  cablePornScore: number;
  weightViolations: RackUnitInstance[];
  frozenUnits: RackUnitInstance[];
  liquidMissingGpuIds: string[];
  issues: DiagnosticIssue[];
  operationalOk: boolean;
  pwrState: PowerButtonState;
}

export function getEffectivePartPrice(partId: PartId, save: SaveData): number {
  const part = getPart(partId);
  if (part.era === 4 && (save.vaultUpgrades.cloud_cert ?? 0) > 0) {
    return Math.round(part.price * 0.95);
  }
  return part.price;
}

export function getEffectiveBudget(mission: MissionSpec, save: SaveData, isSandbox = false): number {
  if (isSandbox) return 9_999_999;
  const multiplier = save.entitlements.sysadminPro ? 1.2 : 1;
  return Math.round(mission.budget * multiplier);
}

export function getMaxAllowedStartU(weightZone: 'any' | 'base_third' | 'base_two_thirds', rackHeightU: number): number {
  if (weightZone === 'base_third') {
    return Math.max(1, Math.floor(rackHeightU / 3));
  }
  if (weightZone === 'base_two_thirds') {
    return Math.max(1, Math.floor((rackHeightU * 2) / 3));
  }
  return rackHeightU;
}

export function canPlaceUnit(
  units: readonly RackUnitInstance[],
  rack: MissionRackConfig,
  partId: PartId,
  startU: number,
): { ok: boolean; reasonKey?: string; params?: Record<string, string | number> } {
  const part = getPart(partId);
  const endU = startU + part.heightU - 1;
  if (startU < 1 || endU > rack.heightU) {
    return { ok: false, reasonKey: 'shop.noSpace', params: { u: part.heightU } };
  }

  // Check overlap on the same rack
  for (const unit of units) {
    if (unit.rackId !== rack.id) continue;
    const uEnd = unit.startU + unit.heightU - 1;
    const overlaps = !(endU < unit.startU || startU > uEnd);
    if (overlaps) {
      return { ok: false, reasonKey: 'shop.noSpace', params: { u: part.heightU } };
    }
  }

  return { ok: true };
}

export function isWeightZoneValid(unit: RackUnitInstance, rack: MissionRackConfig): boolean {
  const part = getPart(unit.partId);
  if (part.weightZone === 'any') return true;
  const maxU = getMaxAllowedStartU(part.weightZone, rack.heightU);
  return unit.startU <= maxU;
}

export function getPortSpec(partId: PartId, portId: string): PortSpec | undefined {
  return getPart(partId).ports.find((p) => p.id === portId);
}

export function getPortCableKind(kind: PortKind): CableKind {
  if (kind === 'psu_in' || kind === 'pdu_out' || kind === 'ups_out') return 'power';
  if (kind === 'liquid_in' || kind === 'liquid_out') return 'liquid';
  return 'data';
}

export function canConnectPorts(
  units: readonly RackUnitInstance[],
  cables: readonly CableLink[],
  fromInstanceId: string,
  fromPortId: string,
  toInstanceId: string,
  toPortId: string,
): { ok: boolean; kind?: CableKind; side?: PortSide; reasonKey?: string } {
  if (fromInstanceId === toInstanceId) {
    return { ok: false, reasonKey: 'diag.sameDevice' };
  }
  const uA = units.find((u) => u.instanceId === fromInstanceId);
  const uB = units.find((u) => u.instanceId === toInstanceId);
  if (!uA || !uB) return { ok: false, reasonKey: 'diag.missingUnit' };

  const pA = getPortSpec(uA.partId, fromPortId);
  const pB = getPortSpec(uB.partId, toPortId);
  if (!pA || !pB) return { ok: false, reasonKey: 'diag.invalidPort' };
  if (pA.side !== pB.side) return { ok: false, reasonKey: 'diag.sideMismatch' };

  const kindA = getPortCableKind(pA.kind);
  const kindB = getPortCableKind(pB.kind);
  if (kindA !== kindB) return { ok: false, reasonKey: 'diag.kindMismatch' };

  // Port occupancy check
  const occupied = cables.some(
    (c) =>
      (c.fromInstanceId === fromInstanceId && c.fromPortId === fromPortId) ||
      (c.toInstanceId === fromInstanceId && c.toPortId === fromPortId) ||
      (c.fromInstanceId === toInstanceId && c.fromPortId === toPortId) ||
      (c.toInstanceId === toInstanceId && c.toPortId === toPortId),
  );
  if (occupied) return { ok: false, reasonKey: 'diag.portOccupied' };

  if (kindA === 'power') {
    const outIn =
      ((pA.kind === 'pdu_out' || pA.kind === 'ups_out') && pB.kind === 'psu_in') ||
      ((pB.kind === 'pdu_out' || pB.kind === 'ups_out') && pA.kind === 'psu_in');
    if (!outIn) return { ok: false, reasonKey: 'diag.powerDirection' };
    if (uA.rackId !== uB.rackId) return { ok: false, reasonKey: 'diag.sameRackPower' };
  }

  if (kindA === 'liquid') {
    const outIn =
      (pA.kind === 'liquid_out' && pB.kind === 'liquid_in') ||
      (pB.kind === 'liquid_out' && pA.kind === 'liquid_in');
    if (!outIn) return { ok: false, reasonKey: 'diag.liquidDirection' };
    if (uA.rackId !== uB.rackId) return { ok: false, reasonKey: 'diag.sameRackLiquid' };
  }

  return { ok: true, kind: kindA, side: pA.side };
}

export function getUnitCableCount(cables: readonly CableLink[], instanceId: string): number {
  return cables.filter((c) => c.fromInstanceId === instanceId || c.toInstanceId === instanceId).length;
}

export function countFrontCrossings(
  units: readonly RackUnitInstance[],
  cables: readonly CableLink[],
  rackId: RackId,
): number {
  const hasGuide = units.some((u) => u.rackId === rackId && u.partId === 'GUIDE_1U');
  const frontSameRack = cables.filter((c) => {
    if (c.side !== 'front') return false;
    const a = units.find((u) => u.instanceId === c.fromInstanceId);
    const b = units.find((u) => u.instanceId === c.toInstanceId);
    if (!a || !b || a.rackId !== rackId || b.rackId !== rackId) return false;
    if (hasGuide && c.routedThroughGuideId) return false;
    return !hasGuide;
  });

  let crossings = 0;
  for (let i = 0; i < frontSameRack.length; i += 1) {
    const c1 = frontSameRack[i]!;
    const a1 = units.find((u) => u.instanceId === c1.fromInstanceId)!;
    const b1 = units.find((u) => u.instanceId === c1.toInstanceId)!;
    const min1 = Math.min(a1.startU, b1.startU);
    const max1 = Math.max(a1.startU, b1.startU);

    for (let j = i + 1; j < frontSameRack.length; j += 1) {
      const c2 = frontSameRack[j]!;
      const a2 = units.find((u) => u.instanceId === c2.fromInstanceId)!;
      const b2 = units.find((u) => u.instanceId === c2.toInstanceId)!;
      const min2 = Math.min(a2.startU, b2.startU);
      const max2 = Math.max(a2.startU, b2.startU);

      if ((min1 < min2 && min2 < max1 && max1 < max2) || (min2 < min1 && min1 < max2 && max2 < max1)) {
        crossings += 1;
      }
    }
  }
  return crossings;
}

function getEffectivePduLine(unit: RackUnitInstance, units: readonly RackUnitInstance[]): PowerLine {
  if (unit.line) return unit.line;
  const sameRackPdus = units
    .filter((u) => u.rackId === unit.rackId && getPart(u.partId).isPowerSource && !getPart(u.partId).isUps)
    .sort((a, b) => a.startU - b.startU);
  const idx = sameRackPdus.findIndex((u) => u.instanceId === unit.instanceId);
  return idx % 2 === 1 ? 'B' : 'A';
}

function evaluateRackPower(
  session: RackSessionState,
  rack: MissionRackConfig,
): RackPowerSummary {
  const rackUnits = session.units.filter((u) => u.rackId === rack.id);
  const powerCables = session.cables.filter((c) => c.kind === 'power');

  const unitMap = new Map(rackUnits.map((u) => [u.instanceId, u]));
  let totalWatts = session.testingActive ? session.stressExtraWatts : 0;

  const pduUnits = rackUnits.filter((u) => getPart(u.partId).isPowerSource && !getPart(u.partId).isUps);
  const upsUnits = rackUnits.filter((u) => getPart(u.partId).isUps);
  const pduCapacityW = pduUnits.reduce((sum, u) => sum + getPart(u.partId).capacityW, 0);
  const upsCapacityW = upsUnits.reduce((sum, u) => sum + getPart(u.partId).capacityW, 0);

  // Track which power source feeds each device & load per PDU
  const pduLoad = new Map<string, number>();
  const upsFedSources = new Set<string>(upsUnits.map((u) => u.instanceId));
  const deviceFeeders = new Map<string, { sourceId: string; line: PowerLine; portId: string; viaUps: boolean }[]>();

  // First pass: UPS -> PDU links
  for (const c of powerCables) {
    const uA = unitMap.get(c.fromInstanceId);
    const uB = unitMap.get(c.toInstanceId);
    if (!uA || !uB) continue;
    const pA = getPortSpec(uA.partId, c.fromPortId);
    const pB = getPortSpec(uB.partId, c.toPortId);
    if (!pA || !pB) continue;
    if (pA.kind === 'ups_out' && pB.kind === 'psu_in' && getPart(uB.partId).isPowerSource) {
      upsFedSources.add(uB.instanceId);
    } else if (pB.kind === 'ups_out' && pA.kind === 'psu_in' && getPart(uA.partId).isPowerSource) {
      upsFedSources.add(uA.instanceId);
    }
  }

  // Second pass: PDU/UPS -> Devices
  for (const c of powerCables) {
    const uA = unitMap.get(c.fromInstanceId);
    const uB = unitMap.get(c.toInstanceId);
    if (!uA || !uB) continue;
    const pA = getPortSpec(uA.partId, c.fromPortId);
    const pB = getPortSpec(uB.partId, c.toPortId);
    if (!pA || !pB) continue;

    let src: RackUnitInstance | null = null;
    let dst: RackUnitInstance | null = null;
    let dstPortId = '';
    if ((pA.kind === 'pdu_out' || pA.kind === 'ups_out') && pB.kind === 'psu_in') {
      src = uA;
      dst = uB;
      dstPortId = pB.id;
    } else if ((pB.kind === 'pdu_out' || pB.kind === 'ups_out') && pA.kind === 'psu_in') {
      src = uB;
      dst = uA;
      dstPortId = pA.id;
    }
    if (!src || !dst) continue;
    if (getPart(dst.partId).isPowerSource) continue; // already counted UPS -> PDU

    const line = getEffectivePduLine(src, session.units);
    const viaUps = upsFedSources.has(src.instanceId);
    const list = deviceFeeders.get(dst.instanceId) ?? [];
    list.push({ sourceId: src.instanceId, line, portId: dstPortId, viaUps });
    deviceFeeders.set(dst.instanceId, list);
  }

  const unpoweredInstanceIds: string[] = [];
  const upsUnprotectedIds: string[] = [];
  const redundantMissingIds: string[] = [];
  let lineAWatts = 0;
  let lineBWatts = 0;

  for (const unit of rackUnits) {
    const part = getPart(unit.partId);
    if (part.psuCount === 0 || part.isPowerSource) continue;
    const feeders = deviceFeeders.get(unit.instanceId) ?? [];
    const activeFeeders = feeders.filter(
      (f) => !(session.phaseATrippedRack === rack.id && f.line === 'A'),
    );

    if (feeders.length === 0 || activeFeeders.length === 0) {
      unpoweredInstanceIds.push(unit.instanceId);
    } else {
      totalWatts += part.watts;
    }

    if (session.mission.validation.requireUpsProtection && !feeders.some((f) => f.viaUps)) {
      upsUnprotectedIds.push(unit.instanceId);
    }

    // Distribute watts across connected feeders (and count worst-case per-line load if redundant)
    const share = feeders.length > 0 ? part.watts / feeders.length : 0;
    const lines = new Set(feeders.map((f) => f.line));
    for (const f of feeders) {
      pduLoad.set(f.sourceId, (pduLoad.get(f.sourceId) ?? 0) + share);
    }
    if (lines.has('A')) lineAWatts += part.watts;
    if (lines.has('B')) lineBWatts += part.watts;

    if (session.mission.validation.requireABRedundancy && part.psuCount === 2) {
      if (!(lines.has('A') && lines.has('B'))) {
        redundantMissingIds.push(unit.instanceId);
      }
    }
  }

  const overloadedPdus: string[] = [];
  for (const pdu of pduUnits) {
    const cap = getPart(pdu.partId).capacityW;
    const load = pduLoad.get(pdu.instanceId) ?? 0;
    const line = getEffectivePduLine(pdu, session.units);
    const worstCase =
      session.mission.validation.requireABRedundancy
        ? line === 'A'
          ? lineAWatts
          : lineBWatts
        : load;
    if (worstCase > cap) {
      overloadedPdus.push(pdu.instanceId);
    }
  }

  let balancedOk = true;
  if (session.mission.validation.requireBalancedPdusOnRack === rack.id) {
    if (pduUnits.length < 2) {
      balancedOk = false;
    } else {
      const loads = pduUnits.map((p) => pduLoad.get(p.instanceId) ?? 0);
      const anyOver = pduUnits.some((p, idx) => (loads[idx] ?? 0) > getPart(p.partId).capacityW);
      const bothUsed = loads.filter((w) => w > 0).length >= 2;
      balancedOk = !anyOver && bothUsed;
    }
  }

  return {
    rackId: rack.id,
    totalWatts,
    pduCapacityW,
    upsCapacityW,
    lineAWatts,
    lineBWatts,
    unpoweredInstanceIds,
    overloadedPdus,
    upsUnprotectedIds,
    redundantMissingIds,
    balancedOk,
  };
}

function evaluateRackThermal(
  session: RackSessionState,
  rack: MissionRackConfig,
): { summary: RackThermalSummary; missingLiquidGpus: string[] } {
  const rackUnits = session.units.filter((u) => u.rackId === rack.id);
  const liquidCables = session.cables.filter((c) => c.kind === 'liquid');
  const unitMap = new Map(rackUnits.map((u) => [u.instanceId, u]));

  let rawHeatC = 0;
  let airCoolingC = 0;
  let liquidCoolingC = 0;
  const unitHeats: { instanceId: string; partId: PartId; startU: number; deltaC: number }[] = [];

  // Map GPU liquid cooling connections
  const cooledGpus = new Set<string>();
  const cduCounts = new Map<string, number>();

  for (const c of liquidCables) {
    const uA = unitMap.get(c.fromInstanceId);
    const uB = unitMap.get(c.toInstanceId);
    if (!uA || !uB) continue;
    let cdu: RackUnitInstance | null = null;
    let gpu: RackUnitInstance | null = null;
    if (uA.partId === 'CDU_LIQ_3U' && uB.partId === 'GPU_NODE_4U') {
      cdu = uA;
      gpu = uB;
    } else if (uB.partId === 'CDU_LIQ_3U' && uA.partId === 'GPU_NODE_4U') {
      cdu = uB;
      gpu = uA;
    }
    if (!cdu || !gpu) continue;
    const count = cduCounts.get(cdu.instanceId) ?? 0;
    const maxGpus = getPart('CDU_LIQ_3U').maxLiquidGpus;
    if (count < maxGpus && !cooledGpus.has(gpu.instanceId)) {
      cduCounts.set(cdu.instanceId, count + 1);
      cooledGpus.add(gpu.instanceId);
      liquidCoolingC += getPart('CDU_LIQ_3U').liquidCoolingPerGpuC;
    }
  }

  const missingLiquidGpus: string[] = [];
  for (const u of rackUnits) {
    const part = getPart(u.partId);
    rawHeatC += part.heatC;
    airCoolingC += part.coolingC;
    const deltaC = part.heatC - part.coolingC - (cooledGpus.has(u.instanceId) ? 40 : 0);
    unitHeats.push({ instanceId: u.instanceId, partId: u.partId, startU: u.startU, deltaC });
    if (u.partId === 'GPU_NODE_4U' && !cooledGpus.has(u.instanceId)) {
      missingLiquidGpus.push(u.instanceId);
    }
  }

  const hasGuide = rackUnits.some((u) => u.partId === 'GUIDE_1U');
  const frontCableCount = session.cables.filter((c) => {
    if (c.side !== 'front') return false;
    const a = unitMap.get(c.fromInstanceId);
    const b = unitMap.get(c.toInstanceId);
    return Boolean(a && b);
  }).length;
  const looseCablePenaltyC = !hasGuide && frontCableCount >= 2 ? 2 : 0;
  const stressExtraHeatC = session.testingActive ? session.stressExtraHeatC : 0;

  const finalTempC = Math.max(
    18,
    rack.ambientC + rawHeatC - airCoolingC - liquidCoolingC + looseCablePenaltyC + stressExtraHeatC,
  );

  let status: RackThermalSummary['status'] = 'ideal';
  if (finalTempC > 75) status = 'shutdown';
  else if (finalTempC > 60) status = 'throttling';
  else if (finalTempC > 50) status = 'operational';

  return {
    summary: {
      rackId: rack.id,
      intakeC: rack.ambientC,
      rawHeatC,
      airCoolingC,
      liquidCoolingC,
      looseCablePenaltyC,
      stressExtraHeatC,
      finalTempC,
      status,
      unitHeats,
    },
    missingLiquidGpus,
  };
}

export function evaluateSession(session: RackSessionState, save: SaveData): EvaluationSnapshot {
  const { mission, units, cables } = session;
  const unitMap = new Map(units.map((u) => [u.instanceId, u]));
  const issues: DiagnosticIssue[] = [];

  // 1. Budget
  const spentBudget = units
    .filter((u) => !u.clientOwned)
    .reduce((sum, u) => sum + getEffectivePartPrice(u.partId, save), 0);
  const baseBudget = mission.budget;
  const effectiveBudget = getEffectiveBudget(mission, save, session.isSandbox);
  const remainingBudget = effectiveBudget - spentBudget;
  const budgetExceeded = !session.isSandbox && spentBudget > effectiveBudget;
  if (budgetExceeded) {
    issues.push({
      code: 'BUDGET_EXCEEDED',
      severity: 'error',
      messageKey: 'shop.insufficientBudget',
    });
  }

  // 2. Required parts
  if (!session.isSandbox) {
    for (const rule of mission.validation.requiredParts) {
      const matched = units.filter(
        (u) => u.partId === rule.partId && (!rule.rackId || u.rackId === rule.rackId),
      );
      if (matched.length < rule.minCount) {
        issues.push({
          code: `MISSING_${rule.partId}`,
          severity: 'error',
          rackId: rule.rackId,
          messageKey: 'diag.missingPart',
          params: {
            count: rule.minCount - matched.length,
            part: CATALOG[rule.partId].shortLabel,
            rack: `RACK ${rule.rackId ?? 'A'}`,
          },
        });
      }
    }
  }

  // 3. Frozen devices
  const frozenUnits = units.filter((u) => u.frozen);
  if (mission.validation.requireZeroFrozen && frozenUnits.length > 0) {
    for (const f of frozenUnits) {
      issues.push({
        code: 'DEVICE_FROZEN',
        severity: 'error',
        rackId: f.rackId,
        instanceIds: [f.instanceId],
        messageKey: 'diag.frozenUnit',
        params: { unit: `${CATALOG[f.partId].shortLabel} (U${f.startU})` },
      });
    }
  }

  // 4. Weight zones
  const weightViolations: RackUnitInstance[] = [];
  for (const rack of mission.racks) {
    for (const u of units.filter((x) => x.rackId === rack.id)) {
      if (!isWeightZoneValid(u, rack)) {
        weightViolations.push(u);
        issues.push({
          code: 'WEIGHT_ZONE',
          severity: 'warning',
          rackId: rack.id,
          instanceIds: [u.instanceId],
          messageKey: 'diag.weightZoneViolation',
          params: { part: CATALOG[u.partId].shortLabel, u: u.startU },
        });
      }
    }
  }

  // 5. Power & Thermal per rack
  const powers = {} as Record<RackId, RackPowerSummary>;
  const thermals = {} as Record<RackId, RackThermalSummary>;
  const liquidMissingGpuIds: string[] = [];
  let maxTempC = 18;
  let totalWatts = 0;
  let totalPduCapacityW = 0;
  let frontCrossings = 0;
  let hasGuideOnAllRacks = true;

  for (const rack of mission.racks) {
    const pwr = evaluateRackPower(session, rack);
    powers[rack.id] = pwr;
    totalWatts += pwr.totalWatts;
    totalPduCapacityW += pwr.pduCapacityW;

    if (pwr.unpoweredInstanceIds.length > 0) {
      const firstId = pwr.unpoweredInstanceIds[0]!;
      const firstU = unitMap.get(firstId);
      issues.push({
        code: 'UNPOWERED',
        severity: 'error',
        rackId: rack.id,
        instanceIds: pwr.unpoweredInstanceIds,
        messageKey: 'diag.unpoweredUnit',
        params: {
          unit: firstU ? `${CATALOG[firstU.partId].shortLabel} (U${firstU.startU})` : `RACK ${rack.id}`,
        },
      });
    }
    if (pwr.overloadedPdus.length > 0 || (rack.maxCircuitWatts && pwr.totalWatts > rack.maxCircuitWatts)) {
      issues.push({
        code: 'POWER_OVERLOAD',
        severity: 'error',
        rackId: rack.id,
        instanceIds: pwr.overloadedPdus,
        messageKey: 'diag.circuitBreakerOverload',
        params: { rack: `RACK ${rack.id}`, load: pwr.totalWatts, cap: rack.maxCircuitWatts ?? pwr.pduCapacityW },
      });
    }
    if (pwr.upsUnprotectedIds.length > 0 && !session.isSandbox) {
      const firstU = unitMap.get(pwr.upsUnprotectedIds[0]!);
      issues.push({
        code: 'UPS_UNPROTECTED',
        severity: 'error',
        rackId: rack.id,
        instanceIds: pwr.upsUnprotectedIds,
        messageKey: 'diag.upsRequired',
        params: { unit: firstU ? CATALOG[firstU.partId].shortLabel : `RACK ${rack.id}` },
      });
    }
    if (pwr.redundantMissingIds.length > 0 && !session.isSandbox) {
      const firstU = unitMap.get(pwr.redundantMissingIds[0]!);
      issues.push({
        code: 'AB_REDUNDANCY_MISSING',
        severity: 'error',
        rackId: rack.id,
        instanceIds: pwr.redundantMissingIds,
        messageKey: 'diag.abMissingLine',
        params: { unit: firstU ? CATALOG[firstU.partId].shortLabel : `RACK ${rack.id}` },
      });
    }
    if (!pwr.balancedOk && !session.isSandbox) {
      issues.push({
        code: 'PDU_UNBALANCED',
        severity: 'error',
        rackId: rack.id,
        messageKey: 'diag.overloadPdu',
        params: { unit: `PDU (RACK ${rack.id})`, load: pwr.totalWatts, cap: pwr.pduCapacityW },
      });
    }

    const { summary: th, missingLiquidGpus } = evaluateRackThermal(session, rack);
    thermals[rack.id] = th;
    maxTempC = Math.max(maxTempC, th.finalTempC);
    liquidMissingGpuIds.push(...missingLiquidGpus);

    if (th.status === 'shutdown') {
      issues.push({
        code: 'THERMAL_SHUTDOWN',
        severity: 'error',
        rackId: rack.id,
        messageKey: 'diag.overheatShutdown',
        params: { rack: `RACK ${rack.id}`, temp: th.finalTempC },
      });
    } else if (th.status === 'throttling') {
      issues.push({
        code: 'THERMAL_THROTTLING',
        severity: 'warning',
        rackId: rack.id,
        messageKey: 'diag.thermalThrottle',
        params: { rack: `RACK ${rack.id}`, temp: th.finalTempC },
      });
    }

    if (mission.validation.requireLiquidCooling && missingLiquidGpus.length > 0) {
      const g = unitMap.get(missingLiquidGpus[0]!);
      issues.push({
        code: 'LIQUID_MISSING',
        severity: 'error',
        rackId: rack.id,
        instanceIds: missingLiquidGpus,
        messageKey: 'diag.liquidMissing',
        params: { unit: g ? `GPU U${g.startU}` : `RACK ${rack.id}` },
      });
    }

    frontCrossings += countFrontCrossings(units, cables, rack.id);
    if (!units.some((u) => u.rackId === rack.id && u.partId === 'GUIDE_1U')) {
      hasGuideOnAllRacks = false;
    }
  }

  // 6. Data Topology Validation (Educational Errors!)
  const dataCables = cables.filter((c) => c.kind === 'data');
  const linkBetween = (partA: PartId, partB: PartId, portFilterA?: (p: PortSpec) => boolean, portFilterB?: (p: PortSpec) => boolean) =>
    dataCables.filter((c) => {
      const uA = unitMap.get(c.fromInstanceId);
      const uB = unitMap.get(c.toInstanceId);
      if (!uA || !uB) return false;
      const pA = getPortSpec(uA.partId, c.fromPortId);
      const pB = getPortSpec(uB.partId, c.toPortId);
      if (!pA || !pB) return false;
      const fwd =
        uA.partId === partA &&
        uB.partId === partB &&
        (!portFilterA || portFilterA(pA)) &&
        (!portFilterB || portFilterB(pB));
      const rev =
        uB.partId === partA &&
        uA.partId === partB &&
        (!portFilterA || portFilterA(pB)) &&
        (!portFilterB || portFilterB(pA));
      return fwd || rev;
    });

  if (!session.isSandbox) {
    const modemToSwitch = linkBetween('MODEM_ISP', 'SWITCH_1G');
    if (modemToSwitch.length > 0 && (mission.validation.requireModemToRouterChain || mission.validation.requireFirewallPerimeter)) {
      issues.push({
        code: 'MODEM_DIRECT_SWITCH',
        severity: 'error',
        instanceIds: modemToSwitch.flatMap((c) => [c.fromInstanceId, c.toInstanceId]),
        messageKey: mission.validation.requireFirewallPerimeter ? 'diag.firewallMissingPerimeter' : 'diag.modemChainBroken',
      });
    }

    const modemToRouterLan = linkBetween('MODEM_ISP', 'ROUTER_SOHO', undefined, (p) => p.kind === 'lan_1g');
    const modemToRouterWan = linkBetween('MODEM_ISP', 'ROUTER_SOHO', undefined, (p) => p.kind === 'wan_isp');
    if (modemToRouterLan.length > 0 && modemToRouterWan.length === 0) {
      issues.push({
        code: 'MODEM_ON_LAN',
        severity: 'error',
        instanceIds: modemToRouterLan.flatMap((c) => [c.fromInstanceId, c.toInstanceId]),
        messageKey: 'diag.modemChainBroken',
      });
    }

    const routerWanToSwitch = linkBetween('ROUTER_SOHO', 'SWITCH_1G', (p) => p.kind === 'wan_isp');
    if (routerWanToSwitch.length > 0) {
      issues.push({
        code: 'ROUTER_WAN_TO_SWITCH',
        severity: 'error',
        instanceIds: routerWanToSwitch.flatMap((c) => [c.fromInstanceId, c.toInstanceId]),
        messageKey: 'diag.modemChainBroken',
      });
    }

    if (mission.validation.requireModemToRouterChain) {
      const routerToSwitch = linkBetween('ROUTER_SOHO', 'SWITCH_1G', (p) => p.kind === 'lan_1g');
      const switchToPatch = linkBetween('SWITCH_1G', 'PATCH_1U');
      if (modemToRouterWan.length === 0 || routerToSwitch.length === 0) {
        issues.push({ code: 'MISSING_MODEM_ROUTER', severity: 'error', messageKey: 'diag.modemChainBroken' });
      }
      if (switchToPatch.length === 0) {
        issues.push({ code: 'MISSING_SWITCH_PATCH', severity: 'error', messageKey: 'diag.disconnectedUnit', params: { unit: 'PATCH 1U' } });
      }
    }

    if (mission.validation.requireFirewallPerimeter) {
      const hasModem = units.some((u) => u.partId === 'MODEM_ISP');
      const modemToFw = linkBetween('MODEM_ISP', 'FIREWALL_1U', undefined, (p) => p.kind === 'wan_isp');
      const fwToSw = [
        ...linkBetween('FIREWALL_1U', 'SWITCH_1G'),
        ...linkBetween('FIREWALL_1U', 'SWITCH_10G'),
        ...linkBetween('FIREWALL_1U', 'SWITCH_100G'),
      ];
      if ((hasModem && modemToFw.length === 0) || (fwToSw.length === 0 && units.some((u) => u.partId === 'FIREWALL_1U'))) {
        issues.push({ code: 'MISSING_FW_PERIMETER', severity: 'error', messageKey: 'diag.firewallMissingPerimeter' });
      }
    }

    const computeParts: PartId[] = ['NAS_2U', 'SRV_WEB_1U', 'SRV_DB_2U', 'SRV_CLOUD_2U', 'NVME_2U', 'GPU_NODE_4U'];
    const disconnectedCompute = units.filter((u) => {
      if (!computeParts.includes(u.partId)) return false;
      return !dataCables.some((c) => c.fromInstanceId === u.instanceId || c.toInstanceId === u.instanceId);
    });
    if (disconnectedCompute.length > 0) {
      const firstC = disconnectedCompute[0]!;
      issues.push({
        code: 'COMPUTE_DISCONNECTED',
        severity: 'error',
        instanceIds: disconnectedCompute.map((u) => u.instanceId),
        messageKey: 'diag.disconnectedUnit',
        params: { unit: `${CATALOG[firstC.partId].shortLabel} (U${firstC.startU})` },
      });
    }

    if (mission.validation.minInterRackLinks) {
      const { kind, count } = mission.validation.minInterRackLinks;
      const interRack = dataCables.filter((c) => {
        const uA = unitMap.get(c.fromInstanceId);
        const uB = unitMap.get(c.toInstanceId);
        if (!uA || !uB || uA.rackId === uB.rackId) return false;
        const pA = getPortSpec(uA.partId, c.fromPortId);
        const pB = getPortSpec(uB.partId, c.toPortId);
        if (!pA || !pB) return false;
        if (kind === 'ib_400g') return pA.kind === 'ib_400g' && pB.kind === 'ib_400g';
        return (
          (pA.kind === 'fiber_100g' || pA.kind === 'ib_400g') &&
          (pB.kind === 'fiber_100g' || pB.kind === 'ib_400g')
        );
      });
      if (interRack.length < count) {
        issues.push({
          code: 'INTER_RACK_MISSING',
          severity: 'error',
          messageKey: 'diag.interRackMissing',
          params: { have: interRack.length, need: count, kind: kind === 'ib_400g' ? '400G IB' : '100G' },
        });
      }
    }
  }

  // Cable Porn Score
  let cablePornScore = 70;
  if (hasGuideOnAllRacks) cablePornScore += 20;
  if (frontCrossings === 0) cablePornScore += 10;
  else cablePornScore -= frontCrossings * 15;
  if ((save.vaultUpgrades.velcro_premium ?? 0) > 0) cablePornScore += 10;
  cablePornScore = Math.max(0, Math.min(100, cablePornScore));

  const blockingErrors = issues.filter((i) => i.severity === 'error');
  const operationalOk = blockingErrors.length === 0;

  let pwrState: PowerButtonState = 'OFF';
  const hasPowerCable = cables.some((c) => c.kind === 'power');
  if (session.testingActive) {
    pwrState = 'TESTANDO';
  } else if (
    frozenUnits.length > 0 ||
    issues.some((i) =>
      ['POWER_OVERLOAD', 'THERMAL_SHUTDOWN', 'BUDGET_EXCEEDED'].includes(i.code) ||
      (!hasPowerCable && i.code === 'MODEM_DIRECT_SWITCH'),
    )
  ) {
    pwrState = 'FALHA';
  } else if ((operationalOk && units.length > 0) || hasPowerCable) {
    pwrState = 'PRONTO';
  }

  return {
    spentBudget,
    effectiveBudget,
    baseBudget,
    remainingBudget,
    budgetExceeded,
    thermals,
    maxTempC,
    powers,
    totalWatts,
    totalPduCapacityW,
    frontCrossings,
    hasGuideOnAllRacks,
    cablePornScore,
    weightViolations,
    frozenUnits,
    liquidMissingGpuIds,
    issues,
    operationalOk,
    pwrState,
  };
}

export function boltsToGrade(bolts: number): GradeLetter {
  if (bolts >= 5) return 'S';
  if (bolts === 4) return 'A';
  if (bolts === 3) return 'B';
  return 'C';
}

export function computeAuditResult(
  session: RackSessionState,
  save: SaveData,
  evalSnap: EvaluationSnapshot,
): AuditResult {
  const { mission, mode } = session;
  const baseSavings = Math.max(0, mission.budget - evalSnap.spentBudget);
  const thermalIdeal = evalSnap.maxTempC <= 50;
  const economyOk = baseSavings >= mission.validation.economyMinSavings;
  const orgOk =
    evalSnap.frontCrossings === 0 &&
    evalSnap.weightViolations.length === 0 &&
    (evalSnap.hasGuideOnAllRacks || evalSnap.cablePornScore >= 90);
  const noHintsOk = session.freeHintsUsed === 0;

  const criteria: AuditCriterion[] = [
    { id: 'operational', passed: evalSnap.operationalOk, labelKey: 'audit.crit.operational' },
    { id: 'thermal', passed: thermalIdeal, labelKey: 'audit.crit.thermal', params: { temp: evalSnap.maxTempC } },
    { id: 'economy', passed: economyOk, labelKey: 'audit.crit.economy', params: { min: mission.validation.economyMinSavings } },
    { id: 'organization', passed: orgOk, labelKey: 'audit.crit.organization', params: { score: evalSnap.cablePornScore } },
    { id: 'no_hints', passed: noHintsOk, labelKey: 'audit.crit.noHints', params: { hints: session.freeHintsUsed } },
  ];

  const rawBolts = criteria.filter((c) => c.passed).length;
  const hintPenalty = session.freeHintsUsed >= 2 ? 1 : 0;
  const finalBolts = evalSnap.operationalOk ? Math.max(1, rawBolts - hintPenalty) : 0;
  const grade = boltsToGrade(finalBolts);

  const boltBonus = finalBolts * mission.bonusPerBolt;
  const gradeSExtra = finalBolts === 5 ? mission.gradeSBonus : 0;
  const modeMultiplier = mode === 'plantao' ? 1.5 : 1;
  const totalPayout = evalSnap.operationalOk
    ? Math.round((mission.baseReward + baseSavings + boltBonus + gradeSExtra) * modeMultiplier)
    : 0;

  const prevRecord = save.missions[mission.id];
  const vaultDelta = prevRecord.claimedBasePayout
    ? Math.max(0, totalPayout - prevRecord.bestVaultPayout)
    : totalPayout;

  const canDoubleWithAd =
    evalSnap.operationalOk &&
    !save.entitlements.sysadminPro &&
    !prevRecord.claimedDoubledAd &&
    vaultDelta > 0;

  return {
    passed: evalSnap.operationalOk,
    criteria,
    rawBolts,
    hintPenalty,
    finalBolts,
    grade,
    baseReward: mission.baseReward,
    budgetSaved: baseSavings,
    boltBonus: boltBonus + gradeSExtra,
    modeMultiplier,
    totalPayout,
    vaultDelta,
    canDoubleWithAd,
  };
}

export function computeSmartHint(
  evalSnap: EvaluationSnapshot,
): { messageKey: string; params?: Record<string, string | number> } {
  if (evalSnap.issues.length > 0) {
    const first = evalSnap.issues[0]!;
    return { messageKey: first.messageKey, params: first.params };
  }
  return { messageKey: 'diag.allGreen' };
}
