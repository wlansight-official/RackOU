import { AdMob, AdmobConsentStatus } from '@capacitor-community/admob';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { APP_CONFIG, getActiveAdMobConfig } from '../config/appConfig';
import type { Entitlements, SaveData } from '../data/types';
import { persistSave } from './storage';

export type SkuId =
  | 'rackou_sysadmin_pro'
  | 'rackou_pack_cables_neon'
  | 'rackou_theme_retro';

interface RackouBillingPluginInterface {
  purchase(opts: { sku: string }): Promise<{ purchased: boolean; sku: string }>;
  restorePurchases(): Promise<{ ownedSkus: string[] }>;
}

const RackouBilling = registerPlugin<RackouBillingPluginInterface>('RackouBilling');

function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

class MonetizationService {
  private initialized = false;
  private umpStatus: 'unknown' | 'obtained' | 'not_required' = 'unknown';

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    const adCfg = getActiveAdMobConfig();
    if (isNativeAndroid()) {
      try {
        await AdMob.initialize({
          initializeForTesting: adCfg.isTestMode,
        });
      } catch {
        // Non-blocking in offline mode
      }
    }
  }

  async requestUmpConsent(forcePrivacyOptions = false): Promise<{ status: string }> {
    if (isNativeAndroid()) {
      try {
        if (forcePrivacyOptions) {
          try {
            await AdMob.showPrivacyOptionsForm();
            this.umpStatus = 'obtained';
            return { status: 'obtained' };
          } catch {
            // Fall through to requestConsentInfo if privacy options form is not yet loaded
          }
        }

        let info = await AdMob.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
          info = await AdMob.showConsentForm();
        }
        this.umpStatus = info.status === AdmobConsentStatus.NOT_REQUIRED ? 'not_required' : 'obtained';
        return { status: this.umpStatus };
      } catch {
        return { status: 'error' };
      }
    }
    this.umpStatus = 'obtained';
    return { status: 'obtained' };
  }

  getUmpStatus(): string {
    return this.umpStatus;
  }

  /**
   * 100% opt-in Rewarded Ad only. Never banners, never interstitials.
   */
  async showRewardedAd(
    save: SaveData,
    placement: 'double_payout' | 'free_diagnostic_hint' | 'daily_bonus',
  ): Promise<{ rewarded: boolean; placement: string; isTestMode: boolean }> {
    if (save.entitlements.sysadminPro) {
      return { rewarded: true, placement, isTestMode: true };
    }

    await this.initialize();
    const adCfg = getActiveAdMobConfig();

    if (isNativeAndroid()) {
      try {
        await AdMob.prepareRewardVideoAd({
          adId: adCfg.rewardedUnitId,
          isTesting: adCfg.isTestMode,
        });
        await AdMob.showRewardVideoAd();
        return { rewarded: true, placement, isTestMode: adCfg.isTestMode };
      } catch {
        return { rewarded: false, placement, isTestMode: adCfg.isTestMode };
      }
    }

    // Web / Dev simulation of Google Test Rewarded Ad
    return new Promise((resolve) => {
      window.setTimeout(() => {
        resolve({ rewarded: true, placement, isTestMode: true });
      }, 260);
    });
  }

  async purchaseSku(save: SaveData, sku: SkuId): Promise<{ ok: boolean; entitlements: Entitlements }> {
    if (isNativeAndroid()) {
      try {
        const res = await RackouBilling.purchase({ sku });
        if (!res.purchased) return { ok: false, entitlements: save.entitlements };
      } catch {
        return { ok: false, entitlements: save.entitlements };
      }
    }

    if (sku === APP_CONFIG.billing.skus.sysadminPro.id) {
      save.entitlements.sysadminPro = true;
    } else if (sku === APP_CONFIG.billing.skus.cablesNeon.id) {
      save.entitlements.cablesNeon = true;
      save.selectedCableTheme = 'neon';
    } else if (sku === APP_CONFIG.billing.skus.themeRetro.id) {
      save.entitlements.themeRetro = true;
      save.selectedCableTheme = 'retro';
    }
    persistSave(save);
    return { ok: true, entitlements: { ...save.entitlements } };
  }

  async restorePurchases(save: SaveData): Promise<{ ok: boolean; restoredCount: number }> {
    let owned: string[] = [];
    if (isNativeAndroid()) {
      try {
        const res = await RackouBilling.restorePurchases();
        owned = res.ownedSkus ?? [];
      } catch {
        return { ok: false, restoredCount: 0 };
      }
    } else {
      if (save.entitlements.sysadminPro) owned.push(APP_CONFIG.billing.skus.sysadminPro.id);
      if (save.entitlements.cablesNeon) owned.push(APP_CONFIG.billing.skus.cablesNeon.id);
      if (save.entitlements.themeRetro) owned.push(APP_CONFIG.billing.skus.themeRetro.id);
    }

    for (const sku of owned) {
      if (sku === APP_CONFIG.billing.skus.sysadminPro.id) save.entitlements.sysadminPro = true;
      if (sku === APP_CONFIG.billing.skus.cablesNeon.id) save.entitlements.cablesNeon = true;
      if (sku === APP_CONFIG.billing.skus.themeRetro.id) save.entitlements.themeRetro = true;
    }
    persistSave(save);
    return { ok: true, restoredCount: owned.length };
  }
}

export const monetizationService = new MonetizationService();
