import rawConfig from '../../app.config.json';
import type { AdMobConfig, AppConfig, BillingConfig, SkuConfig } from '../data/types';

export type { AdMobConfig, AppConfig, BillingConfig, SkuConfig };

export const APP_CONFIG: Readonly<AppConfig> = Object.freeze(rawConfig as AppConfig);

export function getActiveAdMobConfig(): {
  appId: string;
  rewardedUnitId: string;
  isTestMode: boolean;
} {
  const isDev = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  const useProd = APP_CONFIG.admob.useProductionIds && !isDev;
  return {
    appId: useProd ? APP_CONFIG.admob.prodAppId : APP_CONFIG.admob.testAppId,
    rewardedUnitId: useProd
      ? APP_CONFIG.admob.prodRewardedUnitId
      : APP_CONFIG.admob.testRewardedUnitId,
    isTestMode: !useProd,
  };
}

export function getFormattedVersion(): string {
  return `v${APP_CONFIG.versionName} (${APP_CONFIG.versionCode})`;
}

export function getAllSkus(): readonly SkuConfig[] {
  const { sysadminPro, cablesNeon, themeRetro } = APP_CONFIG.billing.skus;
  return [sysadminPro, cablesNeon, themeRetro];
}
