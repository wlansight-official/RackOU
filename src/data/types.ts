export type Locale = 'pt-BR' | 'en-US';
export type EraId = 1 | 2 | 3 | 4 | 5;
export type CareerTier = 'junior' | 'pleno' | 'senior' | 'especialista';
export type MissionId = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10';
export type RackId = 'A' | 'B';
export type PowerLine = 'A' | 'B';

export type PartId =
  | 'MODEM_ISP'
  | 'ROUTER_SOHO'
  | 'PATCH_1U'
  | 'SWITCH_1G'
  | 'FIREWALL_1U'
  | 'SWITCH_10G'
  | 'SWITCH_100G'
  | 'SWITCH_IB400'
  | 'NAS_2U'
  | 'SRV_WEB_1U'
  | 'SRV_DB_2U'
  | 'SRV_CLOUD_2U'
  | 'NVME_2U'
  | 'GPU_NODE_4U'
  | 'PDU_1500'
  | 'UPS_1500'
  | 'PDU_4000'
  | 'UPS_5000'
  | 'PDU_AI_12K'
  | 'BLANKING_1U'
  | 'GUIDE_1U'
  | 'FAN_TRAY_1U'
  | 'AC_INROW_2U'
  | 'CDU_LIQ_3U';

export type WeightZone = 'any' | 'base_third' | 'base_two_thirds';

export type PortSide = 'front' | 'back';

export type PortKind =
  | 'wan_isp'
  | 'lan_1g'
  | 'lan_10g'
  | 'fiber_10g'
  | 'fiber_100g'
  | 'ib_400g'
  | 'patch_out'
  | 'psu_in'
  | 'pdu_out'
  | 'ups_out'
  | 'liquid_in'
  | 'liquid_out';

export interface PortSpec {
  id: string;
  side: PortSide;
  kind: PortKind;
  label: string;
  line?: PowerLine;
}

export interface RackUnitInstance {
  instanceId: string;
  partId: PartId;
  rackId: RackId;
  startU: number; // 1-indexed from bottom (U1 = bottom)
  heightU: number;
  screwed: boolean;
  clientOwned: boolean;
  frozen: boolean;
  failed?: boolean;
  line?: PowerLine;
}

export type CableKind = 'data' | 'power' | 'liquid';

export interface CableLink {
  id: string;
  side: PortSide;
  kind: CableKind;
  fromInstanceId: string;
  fromPortId: string;
  toInstanceId: string;
  toPortId: string;
  routedThroughGuideId?: string;
  color?: string;
}

export type PlayMode = 'zen' | 'padrao' | 'plantao';
export type GradeLetter = 'S' | 'A' | 'B' | 'C';
export type PowerButtonState = 'OFF' | 'PRONTO' | 'TESTANDO' | 'FALHA';
export type RackLayer = 'rede' | 'energia' | 'ar';
export type HubTab = 'missoes' | 'rack' | 'cofre' | 'museu';
export type ScreenRoute = 'splash' | 'title' | 'hub' | 'briefing' | 'sandbox' | 'pro_store';
export type VisualFilter = 'none' | 'crt' | 'amber';

export type PartCategory = 'rede' | 'servidores' | 'energia' | 'extras';
export type ShopFilter = 'all' | 'rede' | 'energia' | 'extras';

export interface PartSpec {
  id: PartId;
  era: EraId;
  category: PartCategory;
  shopTab: Exclude<ShopFilter, 'all'>;
  heightU: 1 | 2 | 3 | 4;
  weightZone: WeightZone;
  price: number;
  watts: number;
  capacityW: number;
  heatC: number;
  coolingC: number;
  liquidCoolingPerGpuC: number;
  maxLiquidGpus: number;
  upsHoldoverSec: number;
  psuCount: 0 | 1 | 2;
  isPassive: boolean;
  isPowerSource: boolean;
  isUps: boolean;
  cablePornBonusPct: number;
  ports: PortSpec[];
  shortLabel: string;
  bodyColor: string;
  textColor: string;
  roleColor: string;
  nameKey: string;
  roleKey: string;
  descKey: string;
}

export interface MissionRackConfig {
  id: RackId;
  label: string;
  heightU: number;
  ambientC: number;
  maxCircuitWatts?: number;
}

export interface RequiredPartRule {
  partId: PartId;
  minCount: number;
  rackId?: RackId;
}

export interface MissionValidationRules {
  requiredParts: RequiredPartRule[];
  requireModemToRouterChain?: boolean;
  requireFirewallPerimeter?: boolean;
  requireUpsProtection?: boolean;
  requireABRedundancy?: boolean;
  requireLiquidCooling?: boolean;
  minInterRackLinks?: {
    kind: 'fiber_100g' | 'ib_400g';
    count: number;
  };
  minConnectedSpeed?: 'lan_1g' | 'lan_10g' | 'fiber_100g' | 'ib_400g';
  requireZeroFrozen?: boolean;
  requireBalancedPdusOnRack?: RackId;
  economyMinSavings: number;
}

export type StressCrisisType =
  | 'morning_load'
  | 'nas_backup_heat'
  | 'street_blackout'
  | 'ddos_black_friday'
  | 'payroll_spike'
  | 'phase_a_trip'
  | 'streaming_peak'
  | 'hotswap_production'
  | 'ai_epoch_1'
  | 'frontier_climax';

export interface StressEventSpec {
  type: StressCrisisType;
  durationSec: number;
  extraHeatC: number;
  extraWatts: number;
  blackoutSec?: number;
  phaseATripRack?: RackId;
  interactiveAction?: 'none' | 'hotswap' | 'pressure_valve';
  requiredTaps?: number;
  titleKey: string;
  descKey: string;
}

export interface MissionSpec {
  id: MissionId;
  order: number;
  era: EraId;
  tier: CareerTier;
  isEraBoss: boolean;
  isRescue: boolean;
  racks: MissionRackConfig[];
  budget: number;
  baseReward: number;
  gradeSBonus: number;
  bonusPerBolt: number;
  plantaoTimeLimitSec: number;
  allowedParts: PartId[];
  initialUnits: RackUnitInstance[];
  initialCables: CableLink[];
  validation: MissionValidationRules;
  stressEvent: StressEventSpec;
  titleKey: string;
  clientKey: string;
  storyKey: string;
  objectiveKeys: string[];
}

export type VaultUpgradeId =
  | 'cable_tester'
  | 'thermal_camera'
  | 'velcro_premium'
  | 'cloud_cert'
  | 'auto_snap_pro'
  | 'office_decor';

export interface VaultUpgradeTier {
  tier: number;
  price: number;
  nameKey: string;
  descKey: string;
  decorProp: 'mug' | 'poster_plant' | 'rgb_led' | 'ups_cat';
}

export interface VaultUpgradeSpec {
  id: VaultUpgradeId;
  price: number;
  maxTier: number;
  tiers?: VaultUpgradeTier[];
  icon: string;
  nameKey: string;
  effectKey: string;
}

export interface MuseumRelicSpec {
  id: string;
  era: EraId;
  year: number;
  cosmeticOnly: true;
  icon: string;
  accentColor: string;
  nameKey: string;
  loreKey: string;
  unlockHintKey: string;
  unlockCondition:
    | { type: 'complete_mission'; missionId: MissionId; minBolts?: number; mode?: PlayMode }
    | { type: 'total_bolts'; minTotal: number }
    | { type: 'perfect_missions'; count: number }
    | { type: 'vault_upgrades'; count: number }
    | { type: 'era_complete'; era: EraId };
}

export interface AchievementSpec {
  id: string;
  playGamesId: string;
  target: number;
  icon: string;
  nameKey: string;
  descKey: string;
}

export interface Entitlements {
  sysadminPro: boolean;
  cablesNeon: boolean;
  themeRetro: boolean;
}

export interface AudioSettings {
  musicEnabled: boolean;
  sfxEnabled: boolean;
}

export interface MissionRecord {
  completed: boolean;
  bestBolts: number;
  bestGrade: GradeLetter | null;
  bestMode: PlayMode | null;
  bestVaultPayout: number;
  claimedBasePayout: boolean;
  claimedDoubledAd: boolean;
}

export interface StreakState {
  currentDays: number;
  lastCompletedDate: string | null;
  weekendPassUsedThisWeek: boolean;
  weekHistory: ('done' | 'rest' | 'miss' | 'future')[];
}

export interface SaveData {
  schemaVersion: 1;
  locale: Locale;
  audio: AudioSettings;
  visualFilter: VisualFilter;
  selectedCableTheme: 'standard' | 'neon' | 'retro';
  vaultBalance: number;
  vaultUpgrades: Record<VaultUpgradeId, number>;
  missions: Record<MissionId, MissionRecord>;
  unlockedRelics: string[];
  achievements: Record<string, { progress: number; unlocked: boolean; unlockedAt?: string }>;
  streak: StreakState;
  entitlements: Entitlements;
  stats: {
    consecutiveGradeS: number;
    totalReboots: number;
    totalHotSwaps: number;
    zeroDowntimeEra4: boolean;
    liquidNoLeakCleared: boolean;
    dailyBonusLastClaimed: string | null;
  };
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface DiagnosticIssue {
  code: string;
  severity: DiagnosticSeverity;
  rackId?: RackId;
  instanceIds?: string[];
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface AuditCriterion {
  id: 'operational' | 'thermal' | 'economy' | 'organization' | 'no_hints';
  passed: boolean;
  labelKey: string;
  params?: Record<string, string | number>;
}

export interface AuditResult {
  passed: boolean;
  criteria: AuditCriterion[];
  rawBolts: number;
  hintPenalty: number;
  finalBolts: number;
  grade: GradeLetter;
  baseReward: number;
  budgetSaved: number;
  boltBonus: number;
  modeMultiplier: number;
  totalPayout: number;
  vaultDelta: number;
  canDoubleWithAd: boolean;
}

export interface SkuConfig {
  readonly id: string;
  readonly priceBRL: string;
  readonly priceUSD: string;
}

export interface AdMobConfig {
  readonly testAppId: string;
  readonly testRewardedUnitId: string;
  readonly prodAppId: string;
  readonly prodRewardedUnitId: string;
  readonly useProductionIds: boolean;
}

export interface BillingConfig {
  readonly skus: {
    readonly sysadminPro: SkuConfig;
    readonly cablesNeon: SkuConfig;
    readonly themeRetro: SkuConfig;
  };
}

export interface AppConfig {
  readonly appName: string;
  readonly studioName: string;
  readonly supportEmail: string;
  readonly packageId: string;
  readonly versionName: string;
  readonly versionCode: number;
  readonly privacyPolicyUrl: string;
  readonly termsOfServiceUrl: string;
  readonly admob: AdMobConfig;
  readonly billing: BillingConfig;
}
