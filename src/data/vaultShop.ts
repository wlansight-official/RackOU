import type { VaultUpgradeId, VaultUpgradeSpec } from './types';

export const VAULT_UPGRADES: readonly VaultUpgradeSpec[] = Object.freeze([
  {
    id: 'cable_tester',
    price: 1500,
    maxTier: 1,
    icon: 'cable_tester',
    nameKey: 'vault.cable_tester.name',
    effectKey: 'vault.cable_tester.effect',
  },
  {
    id: 'thermal_camera',
    price: 3000,
    maxTier: 1,
    icon: 'thermal_camera',
    nameKey: 'vault.thermal_camera.name',
    effectKey: 'vault.thermal_camera.effect',
  },
  {
    id: 'velcro_premium',
    price: 4500,
    maxTier: 1,
    icon: 'velcro_premium',
    nameKey: 'vault.velcro_premium.name',
    effectKey: 'vault.velcro_premium.effect',
  },
  {
    id: 'cloud_cert',
    price: 8000,
    maxTier: 1,
    icon: 'cloud_cert',
    nameKey: 'vault.cloud_cert.name',
    effectKey: 'vault.cloud_cert.effect',
  },
  {
    id: 'auto_snap_pro',
    price: 12000,
    maxTier: 1,
    icon: 'auto_snap_pro',
    nameKey: 'vault.auto_snap_pro.name',
    effectKey: 'vault.auto_snap_pro.effect',
  },
  {
    id: 'office_decor',
    price: 500,
    maxTier: 4,
    icon: 'office_decor',
    nameKey: 'vault.office_decor.name',
    effectKey: 'vault.office_decor.effect',
    tiers: [
      {
        tier: 1,
        price: 500,
        nameKey: 'vault.office_decor.t1.name',
        descKey: 'vault.office_decor.t1.desc',
        decorProp: 'mug',
      },
      {
        tier: 2,
        price: 2000,
        nameKey: 'vault.office_decor.t2.name',
        descKey: 'vault.office_decor.t2.desc',
        decorProp: 'poster_plant',
      },
      {
        tier: 3,
        price: 5000,
        nameKey: 'vault.office_decor.t3.name',
        descKey: 'vault.office_decor.t3.desc',
        decorProp: 'rgb_led',
      },
      {
        tier: 4,
        price: 15000,
        nameKey: 'vault.office_decor.t4.name',
        descKey: 'vault.office_decor.t4.desc',
        decorProp: 'ups_cat',
      },
    ],
  },
]);

export const VAULT_UPGRADE_MAP: Readonly<Record<VaultUpgradeId, VaultUpgradeSpec>> = Object.freeze(
  VAULT_UPGRADES.reduce(
    (acc, upgrade) => {
      acc[upgrade.id] = upgrade;
      return acc;
    },
    {} as Record<VaultUpgradeId, VaultUpgradeSpec>,
  ),
);

export function getVaultUpgrade(id: VaultUpgradeId): VaultUpgradeSpec {
  return VAULT_UPGRADE_MAP[id];
}

export function getNextVaultUpgradePrice(id: VaultUpgradeId, currentTier: number): number | null {
  const spec = getVaultUpgrade(id);
  if (currentTier >= spec.maxTier) return null;
  if (spec.tiers && spec.tiers.length > 0) {
    const next = spec.tiers.find((t) => t.tier === currentTier + 1);
    return next ? next.price : null;
  }
  return spec.price;
}
