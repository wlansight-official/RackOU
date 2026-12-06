import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_LIST, getPart, getPartsForEra } from '../../../src/data/catalog';
import { getMission, MISSIONS } from '../../../src/data/missions';
import { ACHIEVEMENTS, getRelicsByEra, MUSEUM_RELICS } from '../../../src/data/museum';
import type {
  EraId,
  MissionId,
  PartId,
  PortKind,
  PowerLine,
  RackId,
} from '../../../src/data/types';
import { getNextVaultUpgradePrice, VAULT_UPGRADES } from '../../../src/data/vaultShop';

interface GabaritoUnit {
  id: string;
  rack: RackId;
  startU: number;
  partId: PartId;
  clientOwned?: boolean;
  line?: PowerLine;
}

interface GabaritoLink {
  from: [string, string];
  to: [string, string];
  kind: 'data' | 'power' | 'liquid';
}

interface MissionGabarito {
  units: GabaritoUnit[];
  links: GabaritoLink[];
}

function isDataCompatible(a: PortKind, b: PortKind): boolean {
  const pair = new Set<PortKind>([a, b]);
  if (a === b && ['wan_isp', 'lan_1g', 'lan_10g', 'fiber_10g', 'fiber_100g', 'ib_400g'].includes(a)) {
    return true;
  }
  if (pair.has('wan_isp') && (pair.has('lan_1g') || pair.has('lan_10g'))) return true;
  if (pair.has('lan_1g') && (pair.has('lan_10g') || pair.has('patch_out'))) return true;
  if (pair.has('lan_10g') && pair.has('patch_out')) return true;
  return false;
}

function isPowerCompatible(src: PortKind, dst: PortKind, dstPartId: PartId): boolean {
  const dstPart = getPart(dstPartId);
  if (src === 'pdu_out' && dst === 'psu_in' && !dstPart.isPowerSource) return true;
  if (src === 'ups_out' && dst === 'psu_in' && !dstPart.isUps) return true;
  return false;
}

function buildSymmetricM8Gabarito(): MissionGabarito {
  const units: GabaritoUnit[] = [];
  const links: GabaritoLink[] = [];
  for (const r of ['A', 'B'] as const) {
    const p = r.toLowerCase();
    units.push(
      { id: `${p}_upsA`, rack: r, startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: `${p}_upsB`, rack: r, startU: 4, partId: 'UPS_5000', line: 'B' },
      { id: `${p}_pduA`, rack: r, startU: 7, partId: 'PDU_4000', line: 'A' },
      { id: `${p}_pduB`, rack: r, startU: 8, partId: 'PDU_4000', line: 'B' },
      { id: `${p}_ac1`, rack: r, startU: 9, partId: 'AC_INROW_2U' },
      { id: `${p}_ac2`, rack: r, startU: 11, partId: 'AC_INROW_2U' },
      { id: `${p}_fan1`, rack: r, startU: 13, partId: 'FAN_TRAY_1U' },
      { id: `${p}_fan2`, rack: r, startU: 14, partId: 'FAN_TRAY_1U' },
      { id: `${p}_nvme`, rack: r, startU: 15, partId: 'NVME_2U' },
      { id: `${p}_cl1`, rack: r, startU: 17, partId: 'SRV_CLOUD_2U' },
      { id: `${p}_cl2`, rack: r, startU: 19, partId: 'SRV_CLOUD_2U' },
      { id: `${p}_guide`, rack: r, startU: 21, partId: 'GUIDE_1U' },
      { id: `${p}_sw`, rack: r, startU: 22, partId: 'SWITCH_100G' },
    );
    links.push(
      // Data
      { from: [`${p}_sw`, 'f1'], to: [`${p}_cl1`, 'f1'], kind: 'data' },
      { from: [`${p}_sw`, 'f2'], to: [`${p}_cl2`, 'f1'], kind: 'data' },
      { from: [`${p}_sw`, 'f3'], to: [`${p}_nvme`, 'f1'], kind: 'data' },
      // UPS -> PDU
      { from: [`${p}_upsA`, 'pdu1'], to: [`${p}_pduA`, 'in'], kind: 'power' },
      { from: [`${p}_upsB`, 'pdu1'], to: [`${p}_pduB`, 'in'], kind: 'power' },
      // Line A power
      { from: [`${p}_pduA`, 't1'], to: [`${p}_sw`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't2'], to: [`${p}_cl1`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't3'], to: [`${p}_cl2`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't4'], to: [`${p}_nvme`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't5'], to: [`${p}_ac1`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't6'], to: [`${p}_fan1`, 'psuA'], kind: 'power' },
      // Line B power
      { from: [`${p}_pduB`, 't1'], to: [`${p}_sw`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't2'], to: [`${p}_cl1`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't3'], to: [`${p}_cl2`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't4'], to: [`${p}_nvme`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't5'], to: [`${p}_ac2`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduB`, 't6'], to: [`${p}_fan2`, 'psuA'], kind: 'power' },
    );
  }
  links.push(
    { from: ['a_sw', 'ir1'], to: ['b_sw', 'ir1'], kind: 'data' },
    { from: ['a_sw', 'ir2'], to: ['b_sw', 'ir2'], kind: 'data' },
  );
  return { units, links };
}

function buildSymmetricM10Gabarito(): MissionGabarito {
  const units: GabaritoUnit[] = [];
  const links: GabaritoLink[] = [];
  for (const r of ['A', 'B'] as const) {
    const p = r.toLowerCase();
    units.push(
      { id: `${p}_cdu`, rack: r, startU: 1, partId: 'CDU_LIQ_3U' },
      { id: `${p}_gpu1`, rack: r, startU: 4, partId: 'GPU_NODE_4U' },
      { id: `${p}_gpu2`, rack: r, startU: 8, partId: 'GPU_NODE_4U' },
      { id: `${p}_gpu3`, rack: r, startU: 12, partId: 'GPU_NODE_4U' },
      { id: `${p}_pduA`, rack: r, startU: 16, partId: 'PDU_AI_12K', line: 'A' },
      { id: `${p}_pduB`, rack: r, startU: 18, partId: 'PDU_AI_12K', line: 'B' },
      { id: `${p}_ac`, rack: r, startU: 20, partId: 'AC_INROW_2U' },
      { id: `${p}_nvme`, rack: r, startU: 22, partId: 'NVME_2U' },
      { id: `${p}_guide`, rack: r, startU: 24, partId: 'GUIDE_1U' },
      { id: `${p}_sw`, rack: r, startU: 25, partId: 'SWITCH_IB400' },
    );
    links.push(
      // Data
      { from: [`${p}_sw`, 'ib1'], to: [`${p}_gpu1`, 'ib1'], kind: 'data' },
      { from: [`${p}_sw`, 'ib2'], to: [`${p}_gpu2`, 'ib1'], kind: 'data' },
      { from: [`${p}_sw`, 'ib3'], to: [`${p}_gpu3`, 'ib1'], kind: 'data' },
      { from: [`${p}_sw`, 'f1'], to: [`${p}_nvme`, 'f1'], kind: 'data' },
      // Liquid
      { from: [`${p}_cdu`, 'liq1'], to: [`${p}_gpu1`, 'liqIn'], kind: 'liquid' },
      { from: [`${p}_cdu`, 'liq2'], to: [`${p}_gpu2`, 'liqIn'], kind: 'liquid' },
      { from: [`${p}_cdu`, 'liq3'], to: [`${p}_gpu3`, 'liqIn'], kind: 'liquid' },
      // Line A power
      { from: [`${p}_pduA`, 't1'], to: [`${p}_cdu`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't2'], to: [`${p}_gpu1`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't3'], to: [`${p}_gpu2`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't4'], to: [`${p}_gpu3`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't5'], to: [`${p}_nvme`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't6'], to: [`${p}_sw`, 'psuA'], kind: 'power' },
      { from: [`${p}_pduA`, 't7'], to: [`${p}_ac`, 'psuA'], kind: 'power' },
      // Line B power
      { from: [`${p}_pduB`, 't1'], to: [`${p}_cdu`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't2'], to: [`${p}_gpu1`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't3'], to: [`${p}_gpu2`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't4'], to: [`${p}_gpu3`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't5'], to: [`${p}_nvme`, 'psuB'], kind: 'power' },
      { from: [`${p}_pduB`, 't6'], to: [`${p}_sw`, 'psuB'], kind: 'power' },
    );
  }
  links.push(
    { from: ['a_sw', 'ir1'], to: ['b_sw', 'ir1'], kind: 'data' },
    { from: ['a_sw', 'ir2'], to: ['b_sw', 'ir2'], kind: 'data' },
  );
  return { units, links };
}

const GABARITOS: Record<MissionId, MissionGabarito> = {
  M1: {
    units: [
      { id: 'pdu', rack: 'A', startU: 1, partId: 'PDU_1500', line: 'A' },
      { id: 'guide', rack: 'A', startU: 2, partId: 'GUIDE_1U' },
      { id: 'patch', rack: 'A', startU: 3, partId: 'PATCH_1U' },
      { id: 'sw', rack: 'A', startU: 4, partId: 'SWITCH_1G' },
      { id: 'router', rack: 'A', startU: 5, partId: 'ROUTER_SOHO' },
      { id: 'modem', rack: 'A', startU: 6, partId: 'MODEM_ISP' },
    ],
    links: [
      { from: ['modem', 'lan1'], to: ['router', 'wan'], kind: 'data' },
      { from: ['router', 'lan1'], to: ['sw', 'up1'], kind: 'data' },
      { from: ['sw', 'p1'], to: ['patch', 'p1'], kind: 'data' },
      { from: ['pdu', 't1'], to: ['modem', 'psuA'], kind: 'power' },
      { from: ['pdu', 't2'], to: ['router', 'psuA'], kind: 'power' },
      { from: ['pdu', 't3'], to: ['sw', 'psuA'], kind: 'power' },
    ],
  },

  M2: {
    units: [
      { id: 'pdu', rack: 'A', startU: 1, partId: 'PDU_1500', line: 'A' },
      { id: 'blank', rack: 'A', startU: 2, partId: 'BLANKING_1U' },
      { id: 'fan', rack: 'A', startU: 3, partId: 'FAN_TRAY_1U' },
      { id: 'nas', rack: 'A', startU: 4, partId: 'NAS_2U' },
      { id: 'guide', rack: 'A', startU: 6, partId: 'GUIDE_1U' },
      { id: 'patch1', rack: 'A', startU: 7, partId: 'PATCH_1U' },
      { id: 'patch2', rack: 'A', startU: 8, partId: 'PATCH_1U' },
      { id: 'sw', rack: 'A', startU: 9, partId: 'SWITCH_1G' },
      { id: 'router', rack: 'A', startU: 10, partId: 'ROUTER_SOHO' },
      { id: 'modem', rack: 'A', startU: 11, partId: 'MODEM_ISP' },
    ],
    links: [
      { from: ['modem', 'lan1'], to: ['router', 'wan'], kind: 'data' },
      { from: ['router', 'lan1'], to: ['sw', 'up1'], kind: 'data' },
      { from: ['sw', 'p1'], to: ['patch1', 'p1'], kind: 'data' },
      { from: ['sw', 'p2'], to: ['patch2', 'p1'], kind: 'data' },
      { from: ['sw', 'p3'], to: ['nas', 'lan1'], kind: 'data' },
      { from: ['pdu', 't1'], to: ['modem', 'psuA'], kind: 'power' },
      { from: ['pdu', 't2'], to: ['router', 'psuA'], kind: 'power' },
      { from: ['pdu', 't3'], to: ['sw', 'psuA'], kind: 'power' },
      { from: ['pdu', 't4'], to: ['nas', 'psuA'], kind: 'power' },
      { from: ['pdu', 't5'], to: ['fan', 'psuA'], kind: 'power' },
    ],
  },

  M3: {
    units: [
      { id: 'ups', rack: 'A', startU: 1, partId: 'UPS_1500', line: 'A' },
      { id: 'pdu', rack: 'A', startU: 3, partId: 'PDU_1500', line: 'A' },
      { id: 'fan', rack: 'A', startU: 4, partId: 'FAN_TRAY_1U' },
      { id: 'nas', rack: 'A', startU: 5, partId: 'NAS_2U' },
      { id: 'web', rack: 'A', startU: 7, partId: 'SRV_WEB_1U' },
      { id: 'guide', rack: 'A', startU: 8, partId: 'GUIDE_1U' },
      { id: 'patch', rack: 'A', startU: 9, partId: 'PATCH_1U' },
      { id: 'sw', rack: 'A', startU: 10, partId: 'SWITCH_1G' },
      { id: 'router', rack: 'A', startU: 11, partId: 'ROUTER_SOHO' },
      { id: 'modem', rack: 'A', startU: 12, partId: 'MODEM_ISP' },
    ],
    links: [
      { from: ['modem', 'lan1'], to: ['router', 'wan'], kind: 'data' },
      { from: ['router', 'lan1'], to: ['sw', 'up1'], kind: 'data' },
      { from: ['sw', 'p1'], to: ['patch', 'p1'], kind: 'data' },
      { from: ['sw', 'p2'], to: ['web', 'lan1'], kind: 'data' },
      { from: ['sw', 'p3'], to: ['nas', 'lan1'], kind: 'data' },
      { from: ['ups', 'pdu1'], to: ['pdu', 'in'], kind: 'power' },
      { from: ['pdu', 't1'], to: ['modem', 'psuA'], kind: 'power' },
      { from: ['pdu', 't2'], to: ['router', 'psuA'], kind: 'power' },
      { from: ['pdu', 't3'], to: ['sw', 'psuA'], kind: 'power' },
      { from: ['pdu', 't4'], to: ['web', 'psuA'], kind: 'power' },
      { from: ['pdu', 't5'], to: ['nas', 'psuA'], kind: 'power' },
      { from: ['pdu', 't6'], to: ['fan', 'psuA'], kind: 'power' },
    ],
  },

  M4: {
    units: [
      { id: 'm4_pdu', rack: 'A', startU: 1, partId: 'PDU_1500', clientOwned: true, line: 'A' },
      { id: 'pdu2', rack: 'A', startU: 2, partId: 'PDU_1500', line: 'B' },
      { id: 'blank1', rack: 'A', startU: 5, partId: 'BLANKING_1U' },
      { id: 'blank2', rack: 'A', startU: 6, partId: 'BLANKING_1U' },
      { id: 'fan1', rack: 'A', startU: 7, partId: 'FAN_TRAY_1U' },
      { id: 'fan2', rack: 'A', startU: 8, partId: 'FAN_TRAY_1U' },
      { id: 'web2', rack: 'A', startU: 9, partId: 'SRV_WEB_1U' },
      { id: 'm4_nas', rack: 'A', startU: 10, partId: 'NAS_2U', clientOwned: true },
      { id: 'web1', rack: 'A', startU: 12, partId: 'SRV_WEB_1U' },
      { id: 'guide', rack: 'A', startU: 13, partId: 'GUIDE_1U' },
      { id: 'm4_patch', rack: 'A', startU: 14, partId: 'PATCH_1U', clientOwned: true },
      { id: 'm4_router', rack: 'A', startU: 15, partId: 'ROUTER_SOHO', clientOwned: true },
      { id: 'm4_sw', rack: 'A', startU: 16, partId: 'SWITCH_1G', clientOwned: true },
      { id: 'fw', rack: 'A', startU: 17, partId: 'FIREWALL_1U' },
      { id: 'm4_modem', rack: 'A', startU: 18, partId: 'MODEM_ISP', clientOwned: true },
    ],
    links: [
      { from: ['m4_modem', 'lan1'], to: ['fw', 'wan'], kind: 'data' },
      { from: ['fw', 'lan1'], to: ['m4_router', 'wan'], kind: 'data' },
      { from: ['m4_router', 'lan1'], to: ['m4_sw', 'up1'], kind: 'data' },
      { from: ['m4_sw', 'p1'], to: ['m4_patch', 'p1'], kind: 'data' },
      { from: ['m4_sw', 'p2'], to: ['web1', 'lan1'], kind: 'data' },
      { from: ['m4_sw', 'p3'], to: ['web2', 'lan1'], kind: 'data' },
      { from: ['m4_sw', 'p4'], to: ['m4_nas', 'lan1'], kind: 'data' },
      { from: ['m4_pdu', 't1'], to: ['m4_modem', 'psuA'], kind: 'power' },
      { from: ['m4_pdu', 't2'], to: ['fw', 'psuA'], kind: 'power' },
      { from: ['m4_pdu', 't3'], to: ['m4_router', 'psuA'], kind: 'power' },
      { from: ['m4_pdu', 't4'], to: ['m4_sw', 'psuA'], kind: 'power' },
      { from: ['m4_pdu', 't5'], to: ['m4_nas', 'psuA'], kind: 'power' },
      { from: ['pdu2', 't1'], to: ['web1', 'psuA'], kind: 'power' },
      { from: ['pdu2', 't2'], to: ['web2', 'psuA'], kind: 'power' },
      { from: ['pdu2', 't3'], to: ['fan1', 'psuA'], kind: 'power' },
      { from: ['pdu2', 't4'], to: ['fan2', 'psuA'], kind: 'power' },
    ],
  },

  M5: {
    units: [
      { id: 'ups', rack: 'A', startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: 'pdu', rack: 'A', startU: 4, partId: 'PDU_4000', line: 'A' },
      { id: 'ac1', rack: 'A', startU: 5, partId: 'AC_INROW_2U' },
      { id: 'ac2', rack: 'A', startU: 7, partId: 'AC_INROW_2U' },
      { id: 'fan1', rack: 'A', startU: 9, partId: 'FAN_TRAY_1U' },
      { id: 'fan2', rack: 'A', startU: 10, partId: 'FAN_TRAY_1U' },
      { id: 'db1', rack: 'A', startU: 11, partId: 'SRV_DB_2U' },
      { id: 'db2', rack: 'A', startU: 13, partId: 'SRV_DB_2U' },
      { id: 'nas', rack: 'A', startU: 15, partId: 'NAS_2U' },
      { id: 'web1', rack: 'A', startU: 17, partId: 'SRV_WEB_1U' },
      { id: 'web2', rack: 'A', startU: 18, partId: 'SRV_WEB_1U' },
      { id: 'guide', rack: 'A', startU: 19, partId: 'GUIDE_1U' },
      { id: 'sw', rack: 'A', startU: 20, partId: 'SWITCH_10G' },
      { id: 'fw', rack: 'A', startU: 21, partId: 'FIREWALL_1U' },
      { id: 'modem', rack: 'A', startU: 22, partId: 'MODEM_ISP' },
    ],
    links: [
      { from: ['modem', 'lan1'], to: ['fw', 'wan'], kind: 'data' },
      { from: ['fw', 'lan1'], to: ['sw', 'g1'], kind: 'data' },
      { from: ['sw', 'g2'], to: ['db1', 'nic1'], kind: 'data' },
      { from: ['sw', 'g3'], to: ['db2', 'nic1'], kind: 'data' },
      { from: ['sw', 'g4'], to: ['web1', 'lan1'], kind: 'data' },
      { from: ['sw', 'g5'], to: ['web2', 'lan1'], kind: 'data' },
      { from: ['sw', 'g6'], to: ['nas', 'lan1'], kind: 'data' },
      { from: ['ups', 'pdu1'], to: ['pdu', 'in'], kind: 'power' },
      { from: ['pdu', 't1'], to: ['modem', 'psuA'], kind: 'power' },
      { from: ['pdu', 't2'], to: ['fw', 'psuA'], kind: 'power' },
      { from: ['pdu', 't3'], to: ['sw', 'psuA'], kind: 'power' },
      { from: ['pdu', 't4'], to: ['db1', 'psuA'], kind: 'power' },
      { from: ['pdu', 't5'], to: ['db2', 'psuA'], kind: 'power' },
      { from: ['pdu', 't6'], to: ['web1', 'psuA'], kind: 'power' },
      { from: ['pdu', 't7'], to: ['web2', 'psuA'], kind: 'power' },
      { from: ['pdu', 't8'], to: ['nas', 'psuA'], kind: 'power' },
      { from: ['ups', 'u1'], to: ['ac1', 'psuA'], kind: 'power' },
      { from: ['ups', 'u2'], to: ['ac2', 'psuA'], kind: 'power' },
      { from: ['ups', 'u3'], to: ['fan1', 'psuA'], kind: 'power' },
      { from: ['ups', 'u4'], to: ['fan2', 'psuA'], kind: 'power' },
    ],
  },

  M6: {
    units: [
      { id: 'upsA', rack: 'A', startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: 'upsB', rack: 'A', startU: 4, partId: 'UPS_5000', line: 'B' },
      { id: 'pduA', rack: 'A', startU: 7, partId: 'PDU_4000', line: 'A' },
      { id: 'pduB', rack: 'A', startU: 8, partId: 'PDU_4000', line: 'B' },
      { id: 'ac1', rack: 'A', startU: 9, partId: 'AC_INROW_2U' },
      { id: 'ac2', rack: 'A', startU: 11, partId: 'AC_INROW_2U' },
      { id: 'fan', rack: 'A', startU: 13, partId: 'FAN_TRAY_1U' },
      { id: 'db1', rack: 'A', startU: 14, partId: 'SRV_DB_2U' },
      { id: 'db2', rack: 'A', startU: 16, partId: 'SRV_DB_2U' },
      { id: 'db3', rack: 'A', startU: 18, partId: 'SRV_DB_2U' },
      { id: 'guide', rack: 'A', startU: 20, partId: 'GUIDE_1U' },
      { id: 'sw', rack: 'A', startU: 21, partId: 'SWITCH_10G' },
      { id: 'fw', rack: 'A', startU: 22, partId: 'FIREWALL_1U' },
      { id: 'blank', rack: 'A', startU: 23, partId: 'BLANKING_1U' },
    ],
    links: [
      { from: ['fw', 'lan1'], to: ['sw', 'g1'], kind: 'data' },
      { from: ['sw', 'g2'], to: ['db1', 'nic1'], kind: 'data' },
      { from: ['sw', 'g3'], to: ['db2', 'nic1'], kind: 'data' },
      { from: ['sw', 'g4'], to: ['db3', 'nic1'], kind: 'data' },
      { from: ['upsA', 'pdu1'], to: ['pduA', 'in'], kind: 'power' },
      { from: ['upsB', 'pdu1'], to: ['pduB', 'in'], kind: 'power' },
      { from: ['pduA', 't1'], to: ['sw', 'psuA'], kind: 'power' },
      { from: ['pduA', 't2'], to: ['db1', 'psuA'], kind: 'power' },
      { from: ['pduA', 't3'], to: ['db2', 'psuA'], kind: 'power' },
      { from: ['pduA', 't4'], to: ['db3', 'psuA'], kind: 'power' },
      { from: ['pduA', 't5'], to: ['fw', 'psuA'], kind: 'power' },
      { from: ['pduA', 't6'], to: ['ac1', 'psuA'], kind: 'power' },
      { from: ['pduB', 't1'], to: ['sw', 'psuB'], kind: 'power' },
      { from: ['pduB', 't2'], to: ['db1', 'psuB'], kind: 'power' },
      { from: ['pduB', 't3'], to: ['db2', 'psuB'], kind: 'power' },
      { from: ['pduB', 't4'], to: ['db3', 'psuB'], kind: 'power' },
      { from: ['pduB', 't5'], to: ['ac2', 'psuA'], kind: 'power' },
      { from: ['pduB', 't6'], to: ['fan', 'psuA'], kind: 'power' },
    ],
  },

  M7: {
    units: [
      // Rack A
      { id: 'a_ups', rack: 'A', startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: 'a_pdu', rack: 'A', startU: 4, partId: 'PDU_4000', line: 'A' },
      { id: 'a_ac', rack: 'A', startU: 5, partId: 'AC_INROW_2U' },
      { id: 'a_fan', rack: 'A', startU: 7, partId: 'FAN_TRAY_1U' },
      { id: 'a_nvme1', rack: 'A', startU: 8, partId: 'NVME_2U' },
      { id: 'a_nvme2', rack: 'A', startU: 10, partId: 'NVME_2U' },
      { id: 'a_guide', rack: 'A', startU: 12, partId: 'GUIDE_1U' },
      { id: 'a_sw', rack: 'A', startU: 13, partId: 'SWITCH_100G' },
      { id: 'a_fw', rack: 'A', startU: 14, partId: 'FIREWALL_1U' },
      // Rack B
      { id: 'b_ups', rack: 'B', startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: 'b_pdu1', rack: 'B', startU: 4, partId: 'PDU_4000', line: 'A' },
      { id: 'b_pdu2', rack: 'B', startU: 5, partId: 'PDU_4000', line: 'B' },
      { id: 'b_ac1', rack: 'B', startU: 6, partId: 'AC_INROW_2U' },
      { id: 'b_ac2', rack: 'B', startU: 8, partId: 'AC_INROW_2U' },
      { id: 'b_fan', rack: 'B', startU: 10, partId: 'FAN_TRAY_1U' },
      { id: 'b_cl1', rack: 'B', startU: 11, partId: 'SRV_CLOUD_2U' },
      { id: 'b_cl2', rack: 'B', startU: 13, partId: 'SRV_CLOUD_2U' },
      { id: 'b_cl3', rack: 'B', startU: 15, partId: 'SRV_CLOUD_2U' },
      { id: 'b_guide', rack: 'B', startU: 17, partId: 'GUIDE_1U' },
      { id: 'b_sw', rack: 'B', startU: 18, partId: 'SWITCH_100G' },
    ],
    links: [
      // Data
      { from: ['a_fw', 'lan1'], to: ['a_sw', 'up1'], kind: 'data' },
      { from: ['a_sw', 'f1'], to: ['a_nvme1', 'f1'], kind: 'data' },
      { from: ['a_sw', 'f2'], to: ['a_nvme2', 'f1'], kind: 'data' },
      { from: ['a_sw', 'ir1'], to: ['b_sw', 'ir1'], kind: 'data' },
      { from: ['b_sw', 'f1'], to: ['b_cl1', 'f1'], kind: 'data' },
      { from: ['b_sw', 'f2'], to: ['b_cl2', 'f1'], kind: 'data' },
      { from: ['b_sw', 'f3'], to: ['b_cl3', 'f1'], kind: 'data' },
      // Power Rack A
      { from: ['a_ups', 'pdu1'], to: ['a_pdu', 'in'], kind: 'power' },
      { from: ['a_pdu', 't1'], to: ['a_fw', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't2'], to: ['a_sw', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't3'], to: ['a_nvme1', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't4'], to: ['a_nvme2', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't5'], to: ['a_ac', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't6'], to: ['a_fan', 'psuA'], kind: 'power' },
      // Power Rack B (balanced across 2 PDUs fed by UPS)
      { from: ['b_ups', 'pdu1'], to: ['b_pdu1', 'in'], kind: 'power' },
      { from: ['b_ups', 'pdu2'], to: ['b_pdu2', 'in'], kind: 'power' },
      { from: ['b_pdu1', 't1'], to: ['b_sw', 'psuA'], kind: 'power' },
      { from: ['b_pdu1', 't2'], to: ['b_cl1', 'psuA'], kind: 'power' },
      { from: ['b_pdu1', 't3'], to: ['b_cl2', 'psuA'], kind: 'power' },
      { from: ['b_pdu1', 't4'], to: ['b_ac1', 'psuA'], kind: 'power' },
      { from: ['b_pdu2', 't1'], to: ['b_cl3', 'psuA'], kind: 'power' },
      { from: ['b_pdu2', 't2'], to: ['b_ac2', 'psuA'], kind: 'power' },
      { from: ['b_pdu2', 't3'], to: ['b_fan', 'psuA'], kind: 'power' },
    ],
  },

  M8: buildSymmetricM8Gabarito(),

  M9: {
    units: [
      // Rack A
      { id: 'a_ups', rack: 'A', startU: 1, partId: 'UPS_5000', line: 'A' },
      { id: 'a_pdu', rack: 'A', startU: 4, partId: 'PDU_4000', line: 'A' },
      { id: 'a_ac1', rack: 'A', startU: 5, partId: 'AC_INROW_2U' },
      { id: 'a_ac2', rack: 'A', startU: 7, partId: 'AC_INROW_2U' },
      { id: 'a_fan', rack: 'A', startU: 9, partId: 'FAN_TRAY_1U' },
      { id: 'a_nvme1', rack: 'A', startU: 10, partId: 'NVME_2U' },
      { id: 'a_nvme2', rack: 'A', startU: 12, partId: 'NVME_2U' },
      { id: 'a_cloud', rack: 'A', startU: 14, partId: 'SRV_CLOUD_2U' },
      { id: 'a_guide', rack: 'A', startU: 16, partId: 'GUIDE_1U' },
      { id: 'a_sw', rack: 'A', startU: 17, partId: 'SWITCH_100G' },
      { id: 'a_fw', rack: 'A', startU: 18, partId: 'FIREWALL_1U' },
      // Rack B
      { id: 'b_cdu', rack: 'B', startU: 1, partId: 'CDU_LIQ_3U' },
      { id: 'b_gpu1', rack: 'B', startU: 4, partId: 'GPU_NODE_4U' },
      { id: 'b_gpu2', rack: 'B', startU: 8, partId: 'GPU_NODE_4U' },
      { id: 'b_gpu3', rack: 'B', startU: 12, partId: 'GPU_NODE_4U' },
      { id: 'b_pdu', rack: 'B', startU: 16, partId: 'PDU_AI_12K', line: 'A' },
      { id: 'b_ac', rack: 'B', startU: 18, partId: 'AC_INROW_2U' },
      { id: 'b_guide', rack: 'B', startU: 20, partId: 'GUIDE_1U' },
      { id: 'b_sw', rack: 'B', startU: 21, partId: 'SWITCH_IB400' },
    ],
    links: [
      // Data
      { from: ['a_fw', 'lan1'], to: ['a_sw', 'up1'], kind: 'data' },
      { from: ['a_sw', 'f1'], to: ['a_nvme1', 'f1'], kind: 'data' },
      { from: ['a_sw', 'f2'], to: ['a_nvme2', 'f1'], kind: 'data' },
      { from: ['a_sw', 'f3'], to: ['a_cloud', 'f1'], kind: 'data' },
      { from: ['a_sw', 'ir1'], to: ['b_sw', 'f1'], kind: 'data' },
      { from: ['b_sw', 'ib1'], to: ['b_gpu1', 'ib1'], kind: 'data' },
      { from: ['b_sw', 'ib2'], to: ['b_gpu2', 'ib1'], kind: 'data' },
      { from: ['b_sw', 'ib3'], to: ['b_gpu3', 'ib1'], kind: 'data' },
      // Liquid
      { from: ['b_cdu', 'liq1'], to: ['b_gpu1', 'liqIn'], kind: 'liquid' },
      { from: ['b_cdu', 'liq2'], to: ['b_gpu2', 'liqIn'], kind: 'liquid' },
      { from: ['b_cdu', 'liq3'], to: ['b_gpu3', 'liqIn'], kind: 'liquid' },
      // Power Rack A
      { from: ['a_ups', 'pdu1'], to: ['a_pdu', 'in'], kind: 'power' },
      { from: ['a_pdu', 't1'], to: ['a_fw', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't2'], to: ['a_sw', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't3'], to: ['a_nvme1', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't4'], to: ['a_nvme2', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't5'], to: ['a_cloud', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't6'], to: ['a_ac1', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't7'], to: ['a_ac2', 'psuA'], kind: 'power' },
      { from: ['a_pdu', 't8'], to: ['a_fan', 'psuA'], kind: 'power' },
      // Power Rack B
      { from: ['b_pdu', 't1'], to: ['b_cdu', 'psuA'], kind: 'power' },
      { from: ['b_pdu', 't2'], to: ['b_gpu1', 'psuA'], kind: 'power' },
      { from: ['b_pdu', 't3'], to: ['b_gpu2', 'psuA'], kind: 'power' },
      { from: ['b_pdu', 't4'], to: ['b_gpu3', 'psuA'], kind: 'power' },
      { from: ['b_pdu', 't5'], to: ['b_ac', 'psuA'], kind: 'power' },
      { from: ['b_pdu', 't6'], to: ['b_sw', 'psuA'], kind: 'power' },
    ],
  },

  M10: buildSymmetricM10Gabarito(),
};

describe('M1 Season 1 Catalog, Missions, Vault & Museum Data', () => {
  it('defines all 24 official parts with approved 5A fixes and valid port specs', () => {
    expect(Object.keys(CATALOG)).toHaveLength(24);
    expect(CATALOG_LIST).toHaveLength(24);

    // Approved 5A fixes
    expect(CATALOG.FAN_TRAY_1U.era).toBe(1);
    expect(CATALOG.PDU_4000.capacityW).toBe(5000);
    expect(CATALOG.PDU_1500.ports.filter((p) => p.kind === 'pdu_out')).toHaveLength(6);
    expect(CATALOG.UPS_1500.weightZone).toBe('base_third');
    expect(CATALOG.UPS_5000.weightZone).toBe('base_third');
    expect(CATALOG.CDU_LIQ_3U.weightZone).toBe('base_third');
    expect(CATALOG.GPU_NODE_4U.weightZone).toBe('base_two_thirds');

    // Explorer 3 caught port fixes
    expect(CATALOG.SWITCH_100G.ports.filter((p) => p.kind === 'fiber_100g')).toHaveLength(6);
    expect(CATALOG.SWITCH_100G.ports.filter((p) => p.kind === 'lan_10g')).toHaveLength(1);
    expect(CATALOG.SWITCH_IB400.ports.filter((p) => p.kind === 'ib_400g')).toHaveLength(6);
    expect(CATALOG.SWITCH_IB400.ports.filter((p) => p.kind === 'fiber_100g')).toHaveLength(2);
    for (const pduId of ['PDU_1500', 'PDU_4000', 'PDU_AI_12K'] as const) {
      expect(CATALOG[pduId].ports.some((p) => p.id === 'in' && p.kind === 'psu_in')).toBe(true);
    }

    // Era cumulative unlock counts (includes FAN_TRAY_1U moved to Era 1)
    expect(getPartsForEra(1)).toHaveLength(9);
    expect(getPartsForEra(2)).toHaveLength(12);
    expect(getPartsForEra(3)).toHaveLength(17);
    expect(getPartsForEra(4)).toHaveLength(20);
    expect(getPartsForEra(5)).toHaveLength(24);
  });

  it('defines all 10 Season 1 missions with M4 rescue state, Dual-Rack M7-M10, and M10 26U', () => {
    expect(MISSIONS).toHaveLength(10);
    expect(MISSIONS.map((m) => m.id)).toEqual([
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
    ]);

    // Career tiers
    expect(getMission('M1').tier).toBe('junior');
    expect(getMission('M2').tier).toBe('junior');
    expect(getMission('M3').tier).toBe('pleno');
    expect(getMission('M4').tier).toBe('pleno');
    expect(getMission('M5').tier).toBe('senior');
    expect(getMission('M8').tier).toBe('senior');
    expect(getMission('M9').tier).toBe('especialista');
    expect(getMission('M10').tier).toBe('especialista');

    // M4 rescue contract
    const m4 = getMission('M4');
    expect(m4.isRescue).toBe(true);
    expect(m4.initialUnits).toHaveLength(6);
    expect(m4.initialUnits.every((u) => u.clientOwned)).toBe(true);
    expect(m4.initialUnits.find((u) => u.partId === 'ROUTER_SOHO')?.frozen).toBe(true);
    expect(m4.initialCables).toHaveLength(8);
    expect(m4.racks[0].maxCircuitWatts).toBe(1500);

    // M7-M10 dual rack & M10 26U
    for (const id of ['M7', 'M8', 'M9', 'M10'] as const) {
      expect(getMission(id).racks).toHaveLength(2);
    }
    expect(getMission('M10').racks[0].heightU).toBe(26);
    expect(getMission('M10').racks[1].heightU).toBe(26);

    // Exact bonusPerBolt consistency
    for (const m of MISSIONS) {
      expect(m.bonusPerBolt * 5).toBe(m.gradeSBonus);
    }
  });

  it('defines 6 Company Vault upgrades, 15 cosmetic Museum relics (3 per Era), and 6 achievements', () => {
    expect(VAULT_UPGRADES).toHaveLength(6);
    expect(getNextVaultUpgradePrice('office_decor', 0)).toBe(500);
    expect(getNextVaultUpgradePrice('office_decor', 1)).toBe(2000);
    expect(getNextVaultUpgradePrice('office_decor', 2)).toBe(5000);
    expect(getNextVaultUpgradePrice('office_decor', 3)).toBe(15000);
    expect(getNextVaultUpgradePrice('office_decor', 4)).toBeNull();

    expect(MUSEUM_RELICS).toHaveLength(15);
    expect(MUSEUM_RELICS.every((r) => r.cosmeticOnly === true)).toBe(true);
    for (const era of [1, 2, 3, 4, 5] as EraId[]) {
      expect(getRelicsByEra(era)).toHaveLength(3);
    }

    expect(ACHIEVEMENTS).toHaveLength(6);
    const achIds = new Set(ACHIEVEMENTS.map((a) => a.id));
    expect(achIds.has('ach_friday_17h')).toBe(true);
    expect(achIds.has('ach_velcro_master')).toBe(true);
    expect(achIds.has('ach_zero_downtime')).toBe(true);
    expect(achIds.has('ach_water_electricity')).toBe(true);
  });

  it('mathematically proves a valid 5/5 Golden Bolts gabarito for ALL 10 missions', () => {
    for (const mission of MISSIONS) {
      const gab = GABARITOS[mission.id];
      const unitMap = new Map(gab.units.map((u) => [u.id, u]));
      const rackMap = new Map(mission.racks.map((r) => [r.id, r]));

      // 1. Allowed parts, U-bounds, zero overlaps, weight zones, GUIDE_1U per rack
      const occupied = new Set<string>();
      let playerCost = 0;
      const guidesPerRack = new Map<RackId, number>();

      for (const unit of gab.units) {
        const part = getPart(unit.partId);
        const rack = rackMap.get(unit.rack);
        expect(rack, `${mission.id}: rack ${unit.rack}`).toBeDefined();
        expect(mission.allowedParts, `${mission.id}: ${unit.partId} allowed`).toContain(unit.partId);

        const endU = unit.startU + part.heightU - 1;
        expect(unit.startU, `${mission.id} ${unit.id} startU`).toBeGreaterThanOrEqual(1);
        expect(endU, `${mission.id} ${unit.id} endU <= ${rack!.heightU}`).toBeLessThanOrEqual(rack!.heightU);

        for (let u = unit.startU; u <= endU; u += 1) {
          const key = `${unit.rack}:${u}`;
          expect(occupied.has(key), `${mission.id}: overlap at ${key}`).toBe(false);
          occupied.add(key);
        }

        if (part.weightZone === 'base_third') {
          expect(endU, `${mission.id} ${unit.id} base_third`).toBeLessThanOrEqual(
            Math.floor(rack!.heightU / 3),
          );
        } else if (part.weightZone === 'base_two_thirds') {
          expect(endU, `${mission.id} ${unit.id} base_two_thirds`).toBeLessThanOrEqual(
            Math.floor((rack!.heightU * 2) / 3),
          );
        }

        if (!unit.clientOwned) {
          playerCost += part.price;
        }
        if (unit.partId === 'GUIDE_1U') {
          guidesPerRack.set(unit.rack, (guidesPerRack.get(unit.rack) ?? 0) + 1);
        }
      }

      for (const rack of mission.racks) {
        expect(guidesPerRack.get(rack.id) ?? 0, `${mission.id} ${rack.id} GUIDE_1U`).toBeGreaterThanOrEqual(1);
      }

      // 2. Economy Golden Bolt (playerCost <= budget - 60)
      const saved = mission.budget - playerCost;
      expect(saved, `${mission.id} savings (${saved})`).toBeGreaterThanOrEqual(
        mission.validation.economyMinSavings,
      );

      // 3. Required parts satisfied
      for (const req of mission.validation.requiredParts) {
        const count = gab.units.filter(
          (u) => u.partId === req.partId && (!req.rackId || u.rack === req.rackId),
        ).length;
        expect(count, `${mission.id} req ${req.partId}`).toBeGreaterThanOrEqual(req.minCount);
      }

      // 4. Port-level wiring compatibility & zero port collisions
      const usedPorts = new Set<string>();
      const connectedLiquidGpus = new Set<string>();
      const poweredLinesByUnit = new Map<string, Set<PowerLine>>();
      const powerLoadBySource = new Map<string, number>();
      let interRackCount = 0;

      for (const link of gab.links) {
        const fromUnit = unitMap.get(link.from[0]);
        const toUnit = unitMap.get(link.to[0]);
        expect(fromUnit, `${mission.id}: from unit ${link.from[0]}`).toBeDefined();
        expect(toUnit, `${mission.id}: to unit ${link.to[0]}`).toBeDefined();
        expect(fromUnit!.id).not.toBe(toUnit!.id);

        const fromPort = getPart(fromUnit!.partId).ports.find((p) => p.id === link.from[1]);
        const toPort = getPart(toUnit!.partId).ports.find((p) => p.id === link.to[1]);
        expect(fromPort, `${mission.id}: port ${link.from.join('.')}`).toBeDefined();
        expect(toPort, `${mission.id}: port ${link.to.join('.')}`).toBeDefined();

        const fromPortKey = `${fromUnit!.id}.${fromPort!.id}`;
        const toPortKey = `${toUnit!.id}.${toPort!.id}`;
        expect(usedPorts.has(fromPortKey), `${mission.id}: port reuse ${fromPortKey}`).toBe(false);
        expect(usedPorts.has(toPortKey), `${mission.id}: port reuse ${toPortKey}`).toBe(false);
        usedPorts.add(fromPortKey);
        usedPorts.add(toPortKey);

        if (link.kind === 'data') {
          expect(isDataCompatible(fromPort!.kind, toPort!.kind), `${mission.id}: data ${fromPortKey}->${toPortKey}`).toBe(true);
          if (fromUnit!.rack !== toUnit!.rack && mission.validation.minInterRackLinks) {
            if (fromPort!.kind === mission.validation.minInterRackLinks.kind) {
              interRackCount += 1;
            }
          }
        } else if (link.kind === 'power') {
          expect(isPowerCompatible(fromPort!.kind, toPort!.kind, toUnit!.partId), `${mission.id}: power ${fromPortKey}->${toPortKey}`).toBe(true);
          const line: PowerLine = fromUnit!.line ?? 'A';
          if (!poweredLinesByUnit.has(toUnit!.id)) {
            poweredLinesByUnit.set(toUnit!.id, new Set());
          }
          poweredLinesByUnit.get(toUnit!.id)!.add(line);
          const dstWatts = getPart(toUnit!.partId).watts;
          powerLoadBySource.set(fromUnit!.id, (powerLoadBySource.get(fromUnit!.id) ?? 0) + dstWatts);
        } else if (link.kind === 'liquid') {
          expect(fromPort!.kind).toBe('liquid_out');
          expect(toPort!.kind).toBe('liquid_in');
          expect(fromUnit!.rack).toBe(toUnit!.rack);
          connectedLiquidGpus.add(toUnit!.id);
        }
      }

      if (mission.validation.minInterRackLinks) {
        expect(interRackCount, `${mission.id} inter-rack links`).toBeGreaterThanOrEqual(
          mission.validation.minInterRackLinks.count,
        );
      }

      // 5. Power, A+B failover, Circuit breaker, Liquid cooling & Thermal <= 50°C (steady & stress)
      for (const rack of mission.racks) {
        const rackUnits = gab.units.filter((u) => u.rack === rack.id);
        let totalRackWatts = 0;
        let totalHeat = 0;
        let totalCooling = 0;
        let liquidGpusInRack = 0;

        for (const u of rackUnits) {
          const part = getPart(u.partId);
          totalRackWatts += part.watts;
          totalHeat += part.heatC;
          totalCooling += part.coolingC;

          if (part.psuCount >= 1) {
            const lines = poweredLinesByUnit.get(u.id);
            expect(lines && lines.size >= 1, `${mission.id} ${u.id} unpowered`).toBe(true);
            if (mission.validation.requireABRedundancy && part.psuCount === 2) {
              expect(lines?.has('A') && lines?.has('B'), `${mission.id} ${u.id} requires A+B`).toBe(true);
            }
          }

          if (u.partId === 'GPU_NODE_4U' && mission.validation.requireLiquidCooling) {
            expect(connectedLiquidGpus.has(u.id), `${mission.id} ${u.id} missing liquid`).toBe(true);
            liquidGpusInRack += 1;
          }
        }

        const peakRackWatts = totalRackWatts + mission.stressEvent.extraWatts;
        if (rack.maxCircuitWatts) {
          expect(peakRackWatts, `${mission.id} circuit limit`).toBeLessThanOrEqual(rack.maxCircuitWatts);
        }

        // Check per-PDU & A+B failover capacity
        const pdus = rackUnits.filter((u) => getPart(u.partId).isPowerSource && !getPart(u.partId).isUps);
        if (mission.validation.requireABRedundancy) {
          const lineACap = pdus
            .filter((p) => p.line === 'A')
            .reduce((s, p) => s + getPart(p.partId).capacityW, 0);
          const lineBCap = pdus
            .filter((p) => p.line === 'B')
            .reduce((s, p) => s + getPart(p.partId).capacityW, 0);
          expect(peakRackWatts, `${mission.id} ${rack.id} A failover`).toBeLessThanOrEqual(lineACap);
          expect(peakRackWatts, `${mission.id} ${rack.id} B failover`).toBeLessThanOrEqual(lineBCap);
        } else {
          for (const pdu of pdus) {
            const load = (powerLoadBySource.get(pdu.id) ?? 0) + mission.stressEvent.extraWatts;
            expect(load, `${mission.id} ${pdu.id} load`).toBeLessThanOrEqual(getPart(pdu.partId).capacityW);
          }
        }

        const steadyTemp = Math.max(18, rack.ambientC + totalHeat - totalCooling - liquidGpusInRack * 40);
        const peakTemp = Math.max(
          18,
          rack.ambientC + totalHeat + mission.stressEvent.extraHeatC - totalCooling - liquidGpusInRack * 40,
        );
        expect(steadyTemp, `${mission.id} ${rack.id} steady temp`).toBeLessThanOrEqual(50);
        expect(peakTemp, `${mission.id} ${rack.id} peak temp`).toBeLessThanOrEqual(50);
      }
    }
  });
});
