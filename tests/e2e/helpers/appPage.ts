import { expect } from '@playwright/test';
import type { Download, Locator, Page } from '@playwright/test';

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

export const ALL_PART_IDS: readonly PartId[] = [
  'MODEM_ISP',
  'ROUTER_SOHO',
  'PATCH_1U',
  'SWITCH_1G',
  'FIREWALL_1U',
  'SWITCH_10G',
  'SWITCH_100G',
  'SWITCH_IB400',
  'NAS_2U',
  'SRV_WEB_1U',
  'SRV_DB_2U',
  'SRV_CLOUD_2U',
  'NVME_2U',
  'GPU_NODE_4U',
  'PDU_1500',
  'UPS_1500',
  'PDU_4000',
  'UPS_5000',
  'PDU_AI_12K',
  'BLANKING_1U',
  'GUIDE_1U',
  'FAN_TRAY_1U',
  'AC_INROW_2U',
  'CDU_LIQ_3U',
] as const;

export type PlayMode = 'zen' | 'padrao' | 'plantao';
export type GradeLetter = 'S' | 'A' | 'B' | 'C';
export type PowerButtonState = 'OFF' | 'PRONTO' | 'TESTANDO' | 'FALHA';
export type RackLayer = 'rede' | 'energia' | 'ar';
export type RackId = 'A' | 'B';
export type HubTab = 'missoes' | 'rack' | 'cofre' | 'museu';
export type ShopFilter = 'all' | 'rede' | 'energia' | 'extras';
export type MuseumTab = 'pecas' | 'conquistas' | 'cartao';
export type MissionId = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10';
export type SkuId = 'rackou_sysadmin_pro' | 'rackou_pack_cables_neon' | 'rackou_theme_retro';

export interface HudSnapshot {
  budgetText: string;
  budgetValue: number;
  powerText: string;
  powerWatts: number;
  tempText: string;
  tempC: number;
  vaultText: string;
  vaultValue: number;
  timerText: string;
}

export interface AuditSnapshot {
  boltsText: string;
  bolts: number;
  grade: string;
  payoutText: string;
  payoutValue: number;
}

export interface PortSelectorHint {
  labelPattern?: RegExp;
  portKind?: string;
  portIndex?: number;
}

export function parseLocalizedNumber(text: string): number {
  const cleaned = text.replace(/\u00a0/g, ' ').trim();
  const match = cleaned.match(/-?\d[\d.,]*/);
  if (!match) return Number.NaN;
  const raw = match[0];

  const hasDot = raw.includes('.');
  const hasComma = raw.includes(',');

  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator.
    if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
      return Number(raw.replace(/\./g, '').replace(',', '.'));
    }
    return Number(raw.replace(/,/g, ''));
  }

  if (hasComma) {
    const parts = raw.split(',');
    const last = parts[parts.length - 1] ?? '';
    if (parts.length > 2 || last.length === 3) {
      return Number(raw.replace(/,/g, ''));
    }
    return Number(raw.replace(',', '.'));
  }

  if (hasDot) {
    const parts = raw.split('.');
    const last = parts[parts.length - 1] ?? '';
    if (parts.length > 2 || last.length === 3) {
      return Number(raw.replace(/\./g, ''));
    }
    return Number(raw);
  }

  return Number(raw);
}

export function parseWattsFromPowerHud(text: string): number {
  const kwMatch = text.match(/(-?\d[\d.,]*)\s*kW/i);
  if (kwMatch?.[1]) {
    const kw = parseLocalizedNumber(kwMatch[1]);
    return Number.isFinite(kw) ? Math.round(kw * 1000) : Number.NaN;
  }
  return parseLocalizedNumber(text);
}

export function parseTimerSeconds(text: string): number {
  const mmss = text.match(/(\d{1,2}):(\d{2})/);
  if (mmss?.[1] && mmss[2]) {
    return Number(mmss[1]) * 60 + Number(mmss[2]);
  }
  const sec = text.match(/(\d+)\s*s/i);
  if (sec?.[1]) {
    return Number(sec[1]);
  }
  return parseLocalizedNumber(text);
}

async function readDownloadAsBuffer(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  if (!stream) {
    const filePath = await download.path();
    if (!filePath) {
      throw new Error('Download did not produce a readable stream or local file path');
    }
    const fs = await import('node:fs');
    return fs.readFileSync(filePath);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export class AppPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  byTestId(testId: string): Locator {
    return this.page.getByTestId(testId);
  }

  async tapElement(locator: Locator): Promise<void> {
    await expect(locator).toBeVisible();
    await locator.scrollIntoViewIfNeeded();
    await locator.tap();
  }

  // ── Bootstrap, Splash & Title ───────────────────────────────────────────

  async goto(route = '/'): Promise<void> {
    await this.page.goto(route, { waitUntil: 'domcontentloaded' });
  }

  async clearStorage(): Promise<void> {
    await this.page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
  }

  async gotoFresh(route = '/'): Promise<void> {
    await this.goto(route);
    await this.clearStorage();
    await this.page.reload({ waitUntil: 'domcontentloaded' });
  }

  async skipSplashIfVisible(): Promise<void> {
    const titleScreen = this.byTestId('title-screen');
    const skipBtn = this.byTestId('splash-skip-btn');
    await expect(titleScreen.or(skipBtn)).toBeVisible({ timeout: 10_000 });
    if (await skipBtn.isVisible()) {
      await skipBtn.tap();
    }
    await expect(titleScreen).toBeVisible({ timeout: 10_000 });
  }

  async gotoTitle(): Promise<void> {
    await this.goto('/');
    await this.skipSplashIfVisible();
  }

  async enterSeasonMap(): Promise<void> {
    if (await this.byTestId('pro-store-screen').isVisible()) {
      await this.tapElement(this.byTestId('pro-store-screen').locator('[data-action="back-title"]').first());
    }
    if (await this.byTestId('briefing-screen').isVisible()) {
      await this.tapElement(this.byTestId('briefing-screen').locator('[data-action="hub-tab"]').first());
    }
    if (await this.byTestId('title-screen').isVisible()) {
      await this.tapElement(this.byTestId('title-play-btn'));
    } else if (await this.byTestId('nav-tab-missoes').isVisible()) {
      await this.tapElement(this.byTestId('nav-tab-missoes'));
    }
    await expect(this.byTestId('season-map')).toBeVisible({ timeout: 10_000 });
  }

  async tapTitleMode(mode: 'campanha' | 'plantao' | 'sandbox'): Promise<void> {
    await this.tapElement(this.byTestId(`title-mode-${mode}`));
  }

  async openSettingsFromTitle(): Promise<void> {
    await this.tapElement(this.byTestId('title-settings-btn'));
    await expect(this.byTestId('settings-modal')).toBeVisible();
  }

  async openProStoreFromTitle(): Promise<void> {
    await this.tapElement(this.byTestId('title-pro-btn'));
    await expect(this.byTestId('pro-store-screen')).toBeVisible();
  }

  // ── TopBar & 4-Tab Hub ──────────────────────────────────────────────────

  async switchHubTab(tab: HubTab): Promise<void> {
    if (await this.byTestId('briefing-screen').isVisible()) {
      await this.tapElement(this.byTestId('briefing-screen').locator('[data-action="hub-tab"]').first());
    }
    await this.tapElement(this.byTestId(`nav-tab-${tab}`));
    const screenMap: Record<HubTab, string> = {
      missoes: 'season-map',
      rack: 'rack-workspace',
      cofre: 'vault-screen',
      museu: 'museum-screen',
    };
    const expectedScreen = this.byTestId(screenMap[tab]);
    if (tab !== 'rack') {
      await expect(expectedScreen).toBeVisible({ timeout: 10_000 });
    }
  }

  async openSettings(): Promise<void> {
    const topbarBtn = this.byTestId('topbar-settings-btn');
    const titleBtn = this.byTestId('title-settings-btn');
    if (await topbarBtn.isVisible()) {
      await this.tapElement(topbarBtn);
    } else {
      await this.tapElement(titleBtn);
    }
    await expect(this.byTestId('settings-modal')).toBeVisible();
  }

  async closeSettings(): Promise<void> {
    const modal = this.byTestId('settings-modal');
    if (!(await modal.isVisible())) return;
    const closeBtn = modal
      .getByRole('button', { name: /fechar|close|voltar|back|×|✕/i })
      .first();
    if (await closeBtn.isVisible()) {
      await this.tapElement(closeBtn);
    } else {
      await this.page.keyboard.press('Escape');
    }
    await expect(modal).toBeHidden({ timeout: 5_000 });
  }

  async toggleTopbarAudio(): Promise<void> {
    await this.tapElement(this.byTestId('topbar-audio-btn'));
  }

  async readHud(): Promise<HudSnapshot> {
    const budgetEl = this.byTestId('hud-budget');
    const powerEl = this.byTestId('hud-power');
    const tempEl = this.byTestId('hud-temp');
    const vaultEl = this.byTestId('hud-vault');
    const timerEl = this.byTestId('hud-timer');

    const budgetText = (await budgetEl.isVisible()) ? (await budgetEl.innerText()).trim() : '';
    const powerText = (await powerEl.isVisible()) ? (await powerEl.innerText()).trim() : '';
    const tempText = (await tempEl.isVisible()) ? (await tempEl.innerText()).trim() : '';
    const vaultText = (await vaultEl.isVisible()) ? (await vaultEl.innerText()).trim() : '';
    const timerText = (await timerEl.isVisible()) ? (await timerEl.innerText()).trim() : '';

    return {
      budgetText,
      budgetValue: parseLocalizedNumber(budgetText),
      powerText,
      powerWatts: parseWattsFromPowerHud(powerText),
      tempText,
      tempC: parseLocalizedNumber(tempText),
      vaultText,
      vaultValue: parseLocalizedNumber(vaultText),
      timerText,
    };
  }

  // ── Season Map & Briefing ───────────────────────────────────────────────

  missionNode(missionId: MissionId): Locator {
    return this.byTestId(`mission-node-${missionId}`);
  }

  async openMissionBriefing(missionId: MissionId): Promise<void> {
    if (!(await this.byTestId('season-map').isVisible())) {
      await this.enterSeasonMap();
    }
    await this.tapElement(this.missionNode(missionId));
    await expect(this.byTestId('briefing-screen')).toBeVisible({ timeout: 10_000 });
  }

  async selectMode(mode: PlayMode): Promise<void> {
    await this.tapElement(this.byTestId(`mode-card-${mode}`));
  }

  async startBriefedMission(): Promise<void> {
    await this.tapElement(this.byTestId('briefing-start-btn'));
    await expect(this.byTestId('rack-workspace')).toBeVisible({ timeout: 10_000 });
  }

  async startMission(missionId: MissionId, mode: PlayMode = 'padrao'): Promise<void> {
    await this.openMissionBriefing(missionId);
    await this.selectMode(mode);
    await this.startBriefedMission();
  }

  // ── Rack Workspace, Shop & Layers ───────────────────────────────────────

  slotLocator(rackId: RackId, u: number): Locator {
    return this.byTestId(`rack-slot-${rackId}-U${u}`);
  }

  async switchRack(rackId: RackId): Promise<void> {
    await this.tapElement(this.byTestId(`rack-tab-${rackId}`));
  }

  async switchLayer(layer: RackLayer): Promise<void> {
    await this.tapElement(this.byTestId(`layer-tab-${layer}`));
  }

  async tapSlot(rackId: RackId, u: number): Promise<void> {
    const slot = this.slotLocator(rackId, u);
    await expect(slot).toBeVisible();
    await slot.scrollIntoViewIfNeeded();
    await slot.tap({ position: { x: 28, y: 18 } });
  }

  async openShop(filter?: ShopFilter): Promise<void> {
    if (!(await this.byTestId('shop-drawer').isVisible())) {
      await this.tapElement(this.byTestId('btn-open-shop'));
    }
    await expect(this.byTestId('shop-drawer')).toBeVisible();
    if (filter) {
      await this.selectShopFilter(filter);
    }
  }

  async selectShopFilter(filter: ShopFilter): Promise<void> {
    await this.tapElement(this.byTestId(`shop-filter-${filter}`));
  }

  shopBuyButton(partId: PartId): Locator {
    return this.byTestId(`shop-buy-${partId}`);
  }

  async buyPartInShop(partId: PartId): Promise<void> {
    await this.tapElement(this.shopBuyButton(partId));
  }

  async closeShopIfOpen(): Promise<void> {
    const drawer = this.byTestId('shop-drawer');
    if (!(await drawer.isVisible())) return;
    const closeBtn = drawer
      .getByRole('button', { name: /fechar|close|×|✕/i })
      .first();
    if (await closeBtn.isVisible()) {
      await this.tapElement(closeBtn);
    } else {
      await this.page.keyboard.press('Escape');
    }
    await expect(drawer).toBeHidden({ timeout: 5_000 });
  }

  async installPartAtEmptySlot(
    rackId: RackId,
    u: number,
    partId: PartId,
    filter?: ShopFilter,
  ): Promise<void> {
    const rackTab = this.byTestId(`rack-tab-${rackId}`);
    if (await rackTab.isVisible()) {
      await this.switchRack(rackId);
    }
    await this.tapSlot(rackId, u);
    await expect(this.byTestId('shop-drawer')).toBeVisible({ timeout: 5_000 });
    if (filter) {
      await this.selectShopFilter(filter);
    } else if (await this.byTestId('shop-filter-all').isVisible()) {
      await this.selectShopFilter('all');
    }
    await this.buyPartInShop(partId);
    await this.closeShopIfOpen();
  }

  // ── Cabling & Port-to-Port Wiring ───────────────────────────────────────

  async openCables(): Promise<void> {
    if (!(await this.byTestId('cables-drawer').isVisible())) {
      await this.tapElement(this.byTestId('btn-open-cables'));
    }
    await expect(this.byTestId('cables-drawer')).toBeVisible();
  }

  async closeCablesIfOpen(): Promise<void> {
    const drawer = this.byTestId('cables-drawer');
    if (!(await drawer.isVisible())) return;
    const closeBtn = drawer
      .getByRole('button', { name: /fechar|close|×|✕/i })
      .first();
    if (await closeBtn.isVisible()) {
      await this.tapElement(closeBtn);
    } else {
      await this.page.keyboard.press('Escape');
    }
    await expect(drawer).toBeHidden({ timeout: 5_000 });
  }

  async clearCables(): Promise<void> {
    await this.openCables();
    await this.tapElement(this.byTestId('cables-clear-btn'));
  }

  async autoSnapCables(): Promise<void> {
    await this.openCables();
    await this.tapElement(this.byTestId('cables-autosnap-btn'));
  }

  cableUnplugButtons(): Locator {
    return this.byTestId('cables-drawer')
      .locator(
        'button:not([data-testid="cables-clear-btn"]):not([data-testid="cables-autosnap-btn"])',
      )
      .filter({ hasText: /tirar|unplug|remover|remove|desconectar|×|✕/i });
  }

  async unplugFirstCableInDrawer(): Promise<void> {
    await this.openCables();
    const unplugBtns = this.cableUnplugButtons();
    await expect(unplugBtns.first()).toBeVisible();
    await this.tapElement(unplugBtns.first());
  }

  findPortInSlot(rackId: RackId, u: number, hint: PortSelectorHint = {}): Locator {
    const slot = this.slotLocator(rackId, u);
    let candidate = slot.locator('button[data-port-id], [data-port-kind]');
    if (hint.portKind) {
      const byKind = slot.locator(`[data-port-kind="${hint.portKind}"]`);
      return hint.portIndex !== undefined ? byKind.nth(hint.portIndex) : byKind.first();
    }
    if (hint.labelPattern) {
      const byRole = slot.getByRole('button', { name: hint.labelPattern });
      return hint.portIndex !== undefined ? byRole.nth(hint.portIndex) : byRole.first();
    }
    return hint.portIndex !== undefined ? candidate.nth(hint.portIndex) : candidate.first();
  }

  async connectPortsBetweenUnits(
    fromRack: RackId,
    fromU: number,
    fromHint: PortSelectorHint,
    toRack: RackId,
    toU: number,
    toHint: PortSelectorHint,
  ): Promise<void> {
    const fromTab = this.byTestId(`rack-tab-${fromRack}`);
    if (await fromTab.isVisible()) {
      await this.switchRack(fromRack);
    }
    const fromPort = this.findPortInSlot(fromRack, fromU, fromHint);
    await this.tapElement(fromPort);

    if (toRack !== fromRack) {
      await this.switchRack(toRack);
    }
    const toPort = this.findPortInSlot(toRack, toU, toHint);
    await this.tapElement(toPort);
  }

  async wireRearPower(
    rackId: RackId,
    deviceU: number,
    pduU: number,
    outletIndex = 0,
    psuPattern: RegExp = /PSU|AC|PWR|IN/i,
  ): Promise<void> {
    await this.switchLayer('energia');
    await this.connectPortsBetweenUnits(
      rackId,
      deviceU,
      { labelPattern: psuPattern },
      rackId,
      pduU,
      { labelPattern: /T\d|H\d|OUT|PDU|UPS|TOMADA/i, portIndex: outletIndex },
    );
  }

  async wireLiquidHose(
    rackId: RackId,
    cduU: number,
    gpuU: number,
    cduPortIndex = 0,
  ): Promise<void> {
    await this.switchLayer('energia');
    await this.connectPortsBetweenUnits(
      rackId,
      cduU,
      { portKind: 'liquid_out', portIndex: cduPortIndex },
      rackId,
      gpuU,
      { portKind: 'liquid_in' },
    );
  }

  // ── Unit Inspector ──────────────────────────────────────────────────────

  async inspectUnitAt(rackId: RackId, u: number): Promise<void> {
    const rackTab = this.byTestId(`rack-tab-${rackId}`);
    if (await rackTab.isVisible()) {
      await this.switchRack(rackId);
    }
    await this.tapSlot(rackId, u);
    await expect(this.byTestId('unit-inspector')).toBeVisible({ timeout: 5_000 });
  }

  async closeInspectorIfOpen(): Promise<void> {
    const inspector = this.byTestId('unit-inspector');
    if (!(await inspector.isVisible())) return;
    const closeBtn = inspector
      .getByRole('button', { name: /fechar|close|×|✕/i })
      .first();
    if (await closeBtn.isVisible()) {
      await this.tapElement(closeBtn);
    } else {
      await this.page.keyboard.press('Escape');
    }
    await expect(inspector).toBeHidden({ timeout: 5_000 });
  }

  async unscrewSelectedUnit(): Promise<void> {
    await this.tapElement(this.byTestId('inspector-unscrew-btn'));
  }

  async ejectSelectedUnit(): Promise<void> {
    await this.tapElement(this.byTestId('inspector-eject-btn'));
  }

  async rebootSelectedUnit(): Promise<void> {
    await this.tapElement(this.byTestId('inspector-reboot-btn'));
  }

  async findFrozenSlotInRack(rackId: RackId = 'A', maxU = 18): Promise<number> {
    for (let u = 1; u <= maxU; u++) {
      const slot = this.slotLocator(rackId, u);
      if (!(await slot.isVisible())) continue;
      const text = (await slot.innerText()).trim();
      const frozenAttr = await slot.getAttribute('data-frozen');
      if (frozenAttr === 'true' || /TRAVADO|FROZEN|HUNG/i.test(text)) {
        return u;
      }
    }
    throw new Error(`No frozen unit found in rack ${rackId} (U1..U${maxU})`);
  }

  // ── PWR, Stress, Hints & Audit ──────────────────────────────────────────

  async getPowerButtonState(): Promise<PowerButtonState> {
    const state = await this.byTestId('pwr-button').getAttribute('data-pwr-state');
    if (state !== 'OFF' && state !== 'PRONTO' && state !== 'TESTANDO' && state !== 'FALHA') {
      throw new Error(`Unexpected data-pwr-state value: ${String(state)}`);
    }
    return state;
  }

  async triggerPowerTest(): Promise<void> {
    await this.tapElement(this.byTestId('pwr-button'));
  }

  async requestSmartHint(): Promise<void> {
    await this.tapElement(this.byTestId('btn-smart-hint'));
    await expect(this.byTestId('diagnostic-banner')).toBeVisible({ timeout: 5_000 });
  }

  async requestAdHint(): Promise<void> {
    await this.tapElement(this.byTestId('btn-ad-hint'));
    await expect(this.byTestId('diagnostic-banner')).toBeVisible({ timeout: 10_000 });
  }

  async getDiagnosticText(): Promise<string> {
    const banner = this.byTestId('diagnostic-banner');
    await expect(banner).toBeVisible();
    return (await banner.innerText()).trim();
  }

  async waitForStressOverlay(timeoutMs = 10_000): Promise<void> {
    await expect(this.byTestId('stress-overlay')).toBeVisible({ timeout: timeoutMs });
  }

  async tapCrisisHotSwap(timeoutMs = 35_000): Promise<void> {
    const btn = this.byTestId('crisis-hotswap-btn');
    await expect(btn).toBeVisible({ timeout: timeoutMs });
    await this.tapElement(btn);
  }

  async tapCrisisValve(taps = 8, timeoutMs = 35_000): Promise<void> {
    const btn = this.byTestId('crisis-valve-btn');
    await expect(btn).toBeVisible({ timeout: timeoutMs });
    const maxTaps = Math.max(taps, 8);
    for (let i = 0; i < maxTaps; i++) {
      if (!(await btn.isVisible())) break;
      await btn.tap();
      await this.page.waitForTimeout(120);
    }
  }

  async waitForContractAudit(timeoutMs = 45_000): Promise<void> {
    await expect(this.byTestId('contract-audit')).toBeVisible({ timeout: timeoutMs });
  }

  async waitForBoltsRevealComplete(waitMs = 3_000): Promise<AuditSnapshot> {
    await this.waitForContractAudit();
    await this.page.waitForTimeout(waitMs);
    return this.readAudit();
  }

  async readAudit(): Promise<AuditSnapshot> {
    const boltsText = (await this.byTestId('golden-bolts-count').innerText()).trim();
    const grade = (await this.byTestId('audit-grade').innerText()).trim();
    const payoutText = (await this.byTestId('audit-payout').innerText()).trim();
    const boltsMatch = boltsText.match(/(\d)\s*(?:\/\s*5)?/);
    const bolts = boltsMatch?.[1] ? Number(boltsMatch[1]) : parseLocalizedNumber(boltsText);
    return {
      boltsText,
      bolts,
      grade,
      payoutText,
      payoutValue: parseLocalizedNumber(payoutText),
    };
  }

  async claim2xAdPayout(): Promise<void> {
    await this.tapElement(this.byTestId('audit-2x-ad-btn'));
  }

  async proceedToNextMission(): Promise<void> {
    await this.tapElement(this.byTestId('audit-next-mission-btn'));
  }

  // ── Vault, Museum, Sandbox & Pro Store ──────────────────────────────────

  async openVault(): Promise<void> {
    await this.switchHubTab('cofre');
  }

  vaultUpgradeButtons(): Locator {
    return this.page.locator('[data-testid^="vault-buy-"]');
  }

  findVaultUpgradeButtonByPrice(pricePattern: RegExp): Locator {
    const cardWithPrice = this.byTestId('vault-screen')
      .locator('[data-testid^="vault-buy-"]')
      .filter({ hasText: pricePattern });
    return cardWithPrice;
  }

  async buyVaultUpgradeMatching(textPattern: RegExp): Promise<void> {
    const direct = this.vaultUpgradeButtons().filter({ hasText: textPattern }).first();
    if ((await direct.count()) > 0) {
      await this.tapElement(direct);
      return;
    }
    // Fallback: match the card containing the text and click its vault-buy-* button
    const cardBtn = this.byTestId('vault-screen')
      .locator('article')
      .filter({ hasText: textPattern })
      .locator('[data-testid^="vault-buy-"]')
      .first();
    await this.tapElement(cardBtn);
  }

  async openMuseum(tab: MuseumTab = 'pecas'): Promise<void> {
    await this.switchHubTab('museu');
    await this.tapElement(this.byTestId(`museum-tab-${tab}`));
  }

  async exportRackCardPng(): Promise<{ buffer: Buffer; filename: string }> {
    const exportBtn = this.byTestId('rack-card-export-btn');
    await expect(exportBtn).toBeVisible();
    const downloadPromise = this.page.waitForEvent('download', { timeout: 10_000 });
    await this.tapElement(exportBtn);
    const download = await downloadPromise;
    const buffer = await readDownloadAsBuffer(download);
    return { buffer, filename: download.suggestedFilename() };
  }

  async openSandboxFromTitle(): Promise<void> {
    await this.gotoTitle();
    await this.tapTitleMode('sandbox');
  }

  async openProStore(): Promise<void> {
    if (await this.byTestId('title-pro-btn').isVisible()) {
      await this.openProStoreFromTitle();
      return;
    }
    await this.gotoTitle();
    await this.openProStoreFromTitle();
  }

  skuBuyButton(skuId: SkuId): Locator {
    return this.byTestId(`iap-buy-${skuId}`);
  }

  async buySku(skuId: SkuId): Promise<void> {
    await this.tapElement(this.skuBuyButton(skuId));
  }

  async unlockSysAdminProViaUI(): Promise<void> {
    await this.openProStore();
    const btn = this.skuBuyButton('rackou_sysadmin_pro');
    if (await btn.isEnabled()) {
      await this.tapElement(btn);
    }
    await expect(btn).toBeDisabled({ timeout: 5_000 }).catch(async () => {
      await expect(btn).toContainText(/ativo|owned|comprado|pro|✓/i);
    });
  }

  async restorePurchasesInStore(): Promise<void> {
    await this.tapElement(this.byTestId('iap-restore-btn'));
  }

  // ── Settings, Legal, Audio & JSON Save Backup ───────────────────────────

  async setLanguage(lang: 'pt' | 'en'): Promise<void> {
    const wasOpen = await this.byTestId('settings-modal').isVisible();
    if (!wasOpen) {
      await this.openSettings();
    }
    await this.tapElement(this.byTestId(`settings-lang-${lang}`));
    if (!wasOpen) {
      await this.closeSettings();
    }
  }

  async toggleMusic(): Promise<void> {
    await this.tapElement(this.byTestId('settings-music-toggle'));
  }

  async toggleSfx(): Promise<void> {
    await this.tapElement(this.byTestId('settings-sfx-toggle'));
  }

  async toggleCrtFilter(): Promise<void> {
    await this.tapElement(this.byTestId('settings-filter-crt'));
  }

  async openTermsOfService(): Promise<string> {
    await this.tapElement(this.byTestId('settings-tos-btn'));
    const legal = this.byTestId('legal-modal');
    await expect(legal).toBeVisible();
    return (await legal.innerText()).trim();
  }

  async openPrivacyPolicy(): Promise<string> {
    await this.tapElement(this.byTestId('settings-privacy-btn'));
    const legal = this.byTestId('legal-modal');
    await expect(legal).toBeVisible();
    return (await legal.innerText()).trim();
  }

  async closeLegalModal(): Promise<void> {
    await this.tapElement(this.byTestId('legal-modal-close'));
    await expect(this.byTestId('legal-modal')).toBeHidden();
  }

  async triggerUmpConsent(): Promise<void> {
    await this.tapElement(this.byTestId('settings-ump-btn'));
  }

  async restorePurchasesInSettings(): Promise<void> {
    await this.tapElement(this.byTestId('settings-restore-btn'));
  }

  async exportSaveJson(): Promise<string> {
    const wasOpen = await this.byTestId('settings-modal').isVisible();
    if (!wasOpen) {
      await this.openSettings();
    }
    const downloadPromise = this.page.waitForEvent('download', { timeout: 10_000 });
    await this.tapElement(this.byTestId('settings-export-save-btn'));
    const download = await downloadPromise;
    const buffer = await readDownloadAsBuffer(download);
    if (!wasOpen) {
      await this.closeSettings();
    }
    return buffer.toString('utf8');
  }

  async importSaveJson(jsonText: string, fileName = 'rackou-save.json'): Promise<void> {
    const wasOpen = await this.byTestId('settings-modal').isVisible();
    if (!wasOpen) {
      await this.openSettings();
    }
    const input = this.byTestId('settings-import-save-input');
    await input.setInputFiles({
      name: fileName,
      mimeType: 'application/json',
      buffer: Buffer.from(jsonText, 'utf8'),
    });
    if (!wasOpen) {
      await this.closeSettings();
    }
  }

  async resetCampaign(): Promise<void> {
    const wasOpen = await this.byTestId('settings-modal').isVisible();
    if (!wasOpen) {
      await this.openSettings();
    }
    this.page.once('dialog', async (dialog) => {
      await dialog.accept();
    });
    await this.tapElement(this.byTestId('settings-reset-btn'));
    const confirmBtn = this.byTestId('reset-confirm-btn');
    if (await confirmBtn.isVisible({ timeout: 1_500 }).catch(() => false)) {
      await this.tapElement(confirmBtn);
    }
    if (!wasOpen) {
      await this.closeSettings();
    }
  }

  async cancelResetCampaign(): Promise<void> {
    const wasOpen = await this.byTestId('settings-modal').isVisible();
    if (!wasOpen) {
      await this.openSettings();
    }
    this.page.once('dialog', async (dialog) => {
      await dialog.dismiss();
    });
    await this.tapElement(this.byTestId('settings-reset-btn'));
    const cancelBtn = this.byTestId('reset-cancel-btn');
    if (await cancelBtn.isVisible({ timeout: 1_500 }).catch(() => false)) {
      await this.tapElement(cancelBtn);
    }
    if (!wasOpen) {
      await this.closeSettings();
    }
  }

  // ── Full Mission Assembly Helpers (100% Opaque-Box UI Flows) ────────────

  async assembleM1Build(options: { withGuide?: boolean; crossed?: boolean } = {}): Promise<void> {
    const withGuide = options.withGuide ?? true;
    const crossed = options.crossed ?? false;

    if (crossed) {
      // Deliberately interleave vertical positions so front data cables cross cleanly
      await this.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
      await this.installPartAtEmptySlot('A', 4, 'ROUTER_SOHO');
      await this.installPartAtEmptySlot('A', 5, 'SWITCH_1G');
      await this.installPartAtEmptySlot('A', 3, 'PATCH_1U');
      await this.installPartAtEmptySlot('A', 1, 'PDU_1500');
    } else {
      await this.installPartAtEmptySlot('A', 6, 'MODEM_ISP');
      await this.installPartAtEmptySlot('A', 5, 'ROUTER_SOHO');
      await this.installPartAtEmptySlot('A', 4, 'SWITCH_1G');
      await this.installPartAtEmptySlot('A', 3, 'PATCH_1U');
      if (withGuide) {
        await this.installPartAtEmptySlot('A', 2, 'GUIDE_1U');
      }
      await this.installPartAtEmptySlot('A', 1, 'PDU_1500');
    }

    const routerU = crossed ? 4 : 5;
    const switchU = crossed ? 5 : 4;

    // Front Network Chain: MODEM_ISP -> ROUTER_SOHO (WAN), ROUTER_SOHO (LAN) -> SWITCH_1G, SWITCH_1G -> PATCH_1U
    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits(
      'A',
      6,
      { labelPattern: /LAN|OUT|ETH/i },
      'A',
      routerU,
      { labelPattern: /WAN|IN/i },
    );
    await this.connectPortsBetweenUnits(
      'A',
      routerU,
      { labelPattern: /LAN|OUT/i },
      'A',
      switchU,
      { labelPattern: /UP1|UPLINK|WAN|LAN|P1|1G/i, portIndex: 0 },
    );
    await this.connectPortsBetweenUnits(
      'A',
      switchU,
      { labelPattern: /^P1$/i, portIndex: 0 },
      'A',
      3,
      { labelPattern: /MESA|PATCH|LAN|IN|P1|1G/i, portIndex: 0 },
    );

    // Rear Power Chain: MODEM_ISP, ROUTER_SOHO, SWITCH_1G -> PDU_1500
    await this.wireRearPower('A', 6, 1, 0);
    await this.wireRearPower('A', routerU, 1, 1);
    await this.wireRearPower('A', switchU, 1, 2);
  }

  async completeM1ViaUI(
    mode: PlayMode = 'zen',
    options: { withGuide?: boolean; crossed?: boolean } = {},
  ): Promise<AuditSnapshot> {
    await this.startMission('M1', mode);
    await this.assembleM1Build(options);
    await this.triggerPowerTest();
    return this.waitForBoltsRevealComplete(3_000);
  }

  async assembleM2Build(options: { withFan?: boolean; withBlanking?: boolean } = {}): Promise<void> {
    const withFan = options.withFan ?? true;
    const withBlanking = options.withBlanking ?? true;

    await this.installPartAtEmptySlot('A', 12, 'MODEM_ISP');
    await this.installPartAtEmptySlot('A', 11, 'ROUTER_SOHO');
    await this.installPartAtEmptySlot('A', 10, 'SWITCH_1G');
    await this.installPartAtEmptySlot('A', 9, 'PATCH_1U');
    await this.installPartAtEmptySlot('A', 7, 'PATCH_1U');
    await this.installPartAtEmptySlot('A', 8, 'GUIDE_1U');
    await this.installPartAtEmptySlot('A', 5, 'NAS_2U');
    if (withFan) {
      await this.installPartAtEmptySlot('A', 4, 'FAN_TRAY_1U');
    }
    if (withBlanking) {
      await this.installPartAtEmptySlot('A', 3, 'BLANKING_1U');
    }
    await this.installPartAtEmptySlot('A', 1, 'PDU_1500');

    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits('A', 12, { labelPattern: /LAN|OUT/i }, 'A', 11, {
      labelPattern: /WAN|IN/i,
    });
    await this.connectPortsBetweenUnits('A', 11, { labelPattern: /LAN|OUT/i }, 'A', 10, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });
    await this.connectPortsBetweenUnits('A', 10, { labelPattern: /^P1$/i, portIndex: 0 }, 'A', 9, {
      labelPattern: /MESA|PATCH|LAN|1G/i,
    });
    await this.connectPortsBetweenUnits('A', 10, { labelPattern: /^P2$/i, portIndex: 0 }, 'A', 7, {
      labelPattern: /MESA|PATCH|LAN|1G/i,
    });
    await this.connectPortsBetweenUnits('A', 10, { labelPattern: /^P3$/i, portIndex: 0 }, 'A', 5, {
      labelPattern: /LAN|NIC|1G/i,
    });

    await this.wireRearPower('A', 12, 1, 0);
    await this.wireRearPower('A', 11, 1, 1);
    await this.wireRearPower('A', 10, 1, 2);
    await this.wireRearPower('A', 5, 1, 3);
    if (withFan) {
      await this.wireRearPower('A', 4, 1, 4);
    }
  }

  async resolveM4RescueBuild(): Promise<{ frozenU: number }> {
    const frozenU = await this.findFrozenSlotInRack('A', 18);
    await this.inspectUnitAt('A', frozenU);
    await this.rebootSelectedUnit();
    await expect(this.byTestId('inspector-reboot-btn')).toBeHidden({ timeout: 5_000 }).catch(async () => {
      await expect(this.byTestId('inspector-reboot-btn')).toBeDisabled({ timeout: 5_000 });
    });
    await this.closeInspectorIfOpen();

    // Clear tangled cables first, then eject legacy ROUTER_SOHO (U15) replaced by FIREWALL_1U
    await this.clearCables();
    await this.closeCablesIfOpen();
    await this.inspectUnitAt('A', frozenU);
    await this.unscrewSelectedUnit();
    await this.ejectSelectedUnit();

    // Install required M4 additions on empty slots (U18=Modem, U16=SW, U14=Patch, U10-11=NAS, U1=PDU)
    await this.installPartAtEmptySlot('A', 17, 'FIREWALL_1U');
    await this.installPartAtEmptySlot('A', 13, 'SRV_WEB_1U');
    await this.installPartAtEmptySlot('A', 12, 'SRV_WEB_1U');
    await this.installPartAtEmptySlot('A', 9, 'GUIDE_1U');
    await this.installPartAtEmptySlot('A', 7, 'BLANKING_1U');

    // Wire perimeter network & rear power using clean slots (6 active devices -> 6 PDU outlets)
    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits('A', 18, { labelPattern: /LAN|OUT/i }, 'A', 17, {
      labelPattern: /WAN|IN/i,
    });
    await this.connectPortsBetweenUnits('A', 17, { labelPattern: /LAN|OUT/i }, 'A', 16, {
      labelPattern: /UP1|UPLINK|LAN|1G/i,
      portIndex: 0,
    });
    await this.connectPortsBetweenUnits('A', 16, { labelPattern: /^P1$/i, portIndex: 0 }, 'A', 13, {
      labelPattern: /LAN|NIC|1G/i,
    });
    await this.connectPortsBetweenUnits('A', 16, { labelPattern: /^P2$/i, portIndex: 0 }, 'A', 12, {
      labelPattern: /LAN|NIC|1G/i,
    });
    await this.connectPortsBetweenUnits('A', 16, { labelPattern: /^P3$/i, portIndex: 0 }, 'A', 10, {
      labelPattern: /LAN|NIC|1G/i,
    });

    await this.wireRearPower('A', 18, 1, 0);
    await this.wireRearPower('A', 17, 1, 1);
    await this.wireRearPower('A', 16, 1, 2);
    await this.wireRearPower('A', 13, 1, 3);
    await this.wireRearPower('A', 12, 1, 4);
    await this.wireRearPower('A', 10, 1, 5);

    return { frozenU };
  }

  async assembleM6PowerFailoverBuild(options: { splitAB: boolean }): Promise<void> {
    await this.installPartAtEmptySlot('A', 1, 'UPS_5000');
    await this.installPartAtEmptySlot('A', 4, 'UPS_5000');
    await this.installPartAtEmptySlot('A', 7, 'PDU_4000');
    await this.installPartAtEmptySlot('A', 9, 'PDU_4000');
    await this.installPartAtEmptySlot('A', 11, 'AC_INROW_2U');
    await this.installPartAtEmptySlot('A', 13, 'AC_INROW_2U');
    await this.installPartAtEmptySlot('A', 15, 'SRV_DB_2U');
    await this.installPartAtEmptySlot('A', 17, 'SRV_DB_2U');
    await this.installPartAtEmptySlot('A', 19, 'SRV_DB_2U');
    await this.installPartAtEmptySlot('A', 21, 'GUIDE_1U');
    await this.installPartAtEmptySlot('A', 22, 'SWITCH_10G');
    await this.installPartAtEmptySlot('A', 24, 'FIREWALL_1U');

    // Network links: FIREWALL -> SWITCH_10G, 3x SRV_DB_2U -> SWITCH_10G
    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits('A', 24, { labelPattern: /LAN|OUT/i, portIndex: 0 }, 'A', 22, {
      labelPattern: /10G|SFP|LAN/i,
      portIndex: 3,
    });
    for (const [idx, srvU] of [15, 17, 19].entries()) {
      await this.connectPortsBetweenUnits('A', srvU, { labelPattern: /10G|LAN|NIC/i, portIndex: 0 }, 'A', 22, {
        labelPattern: /10G|SFP|LAN/i,
        portIndex: idx,
      });
    }

    // Power links: PDU A (U7) <- UPS A (U1), PDU B (U9) <- UPS B (U4)
    await this.wireRearPower('A', 7, 1, 0, /IN|PSU|AC/i);
    await this.wireRearPower('A', 9, 4, 0, /IN|PSU|AC/i);

    const pduForB = options.splitAB ? 9 : 7;
    await this.wireRearPower('A', 15, 7, 0, /^PSU-A$|^PSU$|^IN$/i);
    await this.wireRearPower('A', 15, pduForB, options.splitAB ? 0 : 1, /^PSU-B$/i);
    await this.wireRearPower('A', 17, 7, options.splitAB ? 1 : 2, /^PSU-A$|^PSU$|^IN$/i);
    await this.wireRearPower('A', 17, pduForB, options.splitAB ? 1 : 3, /^PSU-B$/i);
    await this.wireRearPower('A', 19, 7, options.splitAB ? 2 : 4, /^PSU-A$|^PSU$|^IN$/i);
    await this.wireRearPower('A', 19, pduForB, options.splitAB ? 2 : 5, /^PSU-B$/i);
    await this.wireRearPower('A', 22, 7, options.splitAB ? 3 : 6, /^PSU-A$|^PSU$|^IN$/i);
    if (options.splitAB) {
      await this.wireRearPower('A', 22, 9, 3, /^PSU-B$/i);
    }
    await this.wireRearPower('A', 24, 9, 6, /PSU|IN/i);
    await this.wireRearPower('A', 11, 9, 4, /PSU|IN/i);
    await this.wireRearPower('A', 13, 9, 5, /PSU|IN/i);
  }

  async assembleM8DualRackBuild(): Promise<void> {
    for (const rackId of ['A', 'B'] as const) {
      await this.installPartAtEmptySlot(rackId, 1, 'UPS_5000');
      await this.installPartAtEmptySlot(rackId, 4, 'UPS_5000');
      await this.installPartAtEmptySlot(rackId, 7, 'PDU_4000');
      await this.installPartAtEmptySlot(rackId, 9, 'PDU_4000');
      await this.installPartAtEmptySlot(rackId, 11, 'AC_INROW_2U');
      await this.installPartAtEmptySlot(rackId, 13, 'SRV_CLOUD_2U');
      await this.installPartAtEmptySlot(rackId, 15, 'SRV_CLOUD_2U');
      await this.installPartAtEmptySlot(rackId, 17, 'NVME_2U');
      await this.installPartAtEmptySlot(rackId, 19, 'GUIDE_1U');
      await this.installPartAtEmptySlot(rackId, 20, 'SWITCH_100G');
      await this.installPartAtEmptySlot(rackId, 22, 'AC_INROW_2U');

      await this.switchLayer('rede');
      await this.connectPortsBetweenUnits(rackId, 13, { labelPattern: /100G|10G|NIC/i, portIndex: 0 }, rackId, 20, {
        labelPattern: /^F1$|100G|QSFP|PORT/i,
        portIndex: 0,
      });
      await this.connectPortsBetweenUnits(rackId, 15, { labelPattern: /100G|10G|NIC/i, portIndex: 0 }, rackId, 20, {
        labelPattern: /^F2$|100G|QSFP|PORT/i,
        portIndex: 0,
      });
      await this.connectPortsBetweenUnits(rackId, 17, { labelPattern: /100G|10G|NIC/i, portIndex: 0 }, rackId, 20, {
        labelPattern: /^F3$|100G|QSFP|PORT/i,
        portIndex: 0,
      });

      await this.wireRearPower(rackId, 7, 1, 0, /IN|PSU|AC/i);
      await this.wireRearPower(rackId, 9, 4, 0, /IN|PSU|AC/i);
      await this.wireRearPower(rackId, 13, 7, 0, /^PSU-A$|^PSU$/i);
      await this.wireRearPower(rackId, 13, 9, 0, /^PSU-B$/i);
      await this.wireRearPower(rackId, 15, 7, 1, /^PSU-A$|^PSU$/i);
      await this.wireRearPower(rackId, 15, 9, 1, /^PSU-B$/i);
      await this.wireRearPower(rackId, 17, 7, 2, /^PSU-A$|^PSU$/i);
      await this.wireRearPower(rackId, 17, 9, 2, /^PSU-B$/i);
      await this.wireRearPower(rackId, 20, 7, 3, /^PSU-A$|^PSU$/i);
      await this.wireRearPower(rackId, 20, 9, 3, /^PSU-B$/i);
      await this.wireRearPower(rackId, 11, 7, 4, /PSU|IN/i);
      await this.wireRearPower(rackId, 22, 9, 4, /PSU|IN/i);
    }

    // 2x Redundant 100G Inter-Rack Fiber Links
    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits('A', 20, { labelPattern: /^IR1$|100G|INTER|QSFP/i, portIndex: 0 }, 'B', 20, {
      labelPattern: /^IR1$|100G|INTER|QSFP/i,
      portIndex: 0,
    });
    await this.connectPortsBetweenUnits('A', 20, { labelPattern: /^IR2$|100G|INTER|QSFP/i, portIndex: 0 }, 'B', 20, {
      labelPattern: /^IR2$|100G|INTER|QSFP/i,
      portIndex: 0,
    });
  }

  async assembleM10DualRackBuild(): Promise<void> {
    for (const rackId of ['A', 'B'] as const) {
      await this.installPartAtEmptySlot(rackId, 1, 'CDU_LIQ_3U');
      await this.installPartAtEmptySlot(rackId, 4, 'GPU_NODE_4U');
      await this.installPartAtEmptySlot(rackId, 8, 'GPU_NODE_4U');
      await this.installPartAtEmptySlot(rackId, 12, 'GPU_NODE_4U');
      await this.installPartAtEmptySlot(rackId, 16, 'NVME_2U');
      await this.installPartAtEmptySlot(rackId, 18, 'PDU_AI_12K');
      await this.installPartAtEmptySlot(rackId, 20, 'PDU_AI_12K');
      await this.installPartAtEmptySlot(rackId, 22, 'AC_INROW_2U');
      await this.installPartAtEmptySlot(rackId, 24, 'GUIDE_1U');
      await this.installPartAtEmptySlot(rackId, 25, 'SWITCH_IB400');

      // Front IB400G links: 3x GPU -> SWITCH_IB400 (IB1..IB3) & NVME -> SWITCH_IB400 (100G-1)
      await this.switchLayer('rede');
      for (const [idx, nodeU] of [4, 8, 12].entries()) {
        await this.connectPortsBetweenUnits(rackId, nodeU, { labelPattern: /^IB1$/i, portIndex: 0 }, rackId, 25, {
          labelPattern: new RegExp(`^IB${idx + 1}$`, 'i'),
          portIndex: 0,
        });
      }
      await this.connectPortsBetweenUnits(rackId, 16, { labelPattern: /^100G-1$/i, portIndex: 0 }, rackId, 25, {
        labelPattern: /^100G-1$/i,
        portIndex: 0,
      });

      // Rear A+B Power
      for (const [idx, nodeU] of [4, 8, 12, 16, 25].entries()) {
        await this.wireRearPower(rackId, nodeU, 18, idx, /^PSU-A$|^PSU$/i);
        await this.wireRearPower(rackId, nodeU, 20, idx, /^PSU-B$/i);
      }
      await this.wireRearPower(rackId, 1, 18, 5, /^PSU-A$|^PSU$/i);
      await this.wireRearPower(rackId, 1, 20, 5, /^PSU-B$/i);
      await this.wireRearPower(rackId, 22, 20, 6, /PSU|IN/i);

      // Rear Liquid Cooling Hoses: CDU_LIQ_3U (U1) -> 3x GPU_NODE_4U
      await this.wireLiquidHose(rackId, 1, 4, 0);
      await this.wireLiquidHose(rackId, 1, 8, 1);
      await this.wireLiquidHose(rackId, 1, 12, 2);
    }

    // 2x Redundant 400G InfiniBand Inter-Rack Links
    await this.switchLayer('rede');
    await this.connectPortsBetweenUnits('A', 25, { labelPattern: /^IR1$/i, portIndex: 0 }, 'B', 25, {
      labelPattern: /^IR1$/i,
      portIndex: 0,
    });
    await this.connectPortsBetweenUnits('A', 25, { labelPattern: /^IR2$/i, portIndex: 0 }, 'B', 25, {
      labelPattern: /^IR2$/i,
      portIndex: 0,
    });
  }
}
