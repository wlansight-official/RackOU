import type { PartId, PowerButtonState } from '../data/types';

export function pxIcon(name: string, size = 16, color = 'currentColor'): string {
  const shapes: Record<string, string> = {
    gear: `<rect x="6" y="1" width="4" height="3" fill="${color}"/><rect x="6" y="12" width="4" height="3" fill="${color}"/><rect x="1" y="6" width="3" height="4" fill="${color}"/><rect x="12" y="6" width="3" height="4" fill="${color}"/><rect x="3" y="3" width="10" height="10" fill="${color}"/><rect x="6" y="6" width="4" height="4" fill="#0E0F0E"/>`,
    coin: `<rect x="4" y="2" width="8" height="12" fill="#FFB000"/><rect x="2" y="4" width="12" height="8" fill="#FFB000"/><rect x="5" y="4" width="6" height="8" fill="#FFD23F"/><rect x="7" y="5" width="2" height="6" fill="#A06F00"/>`,
    boltPwr: `<polygon points="9,1 3,9 8,9 7,15 13,7 8,7" fill="${color}"/>`,
    temp: `<rect x="6" y="2" width="4" height="8" fill="none" stroke="${color}" stroke-width="2"/><rect x="5" y="10" width="6" height="4" fill="${color}"/><rect x="7" y="5" width="2" height="5" fill="${color}"/>`,
    clock: `<rect x="3" y="3" width="10" height="10" fill="none" stroke="${color}" stroke-width="2"/><rect x="7" y="5" width="2" height="4" fill="${color}"/><rect x="7" y="8" width="4" height="2" fill="${color}"/>`,
    musicOn: `<rect x="6" y="3" width="2" height="9" fill="${color}"/><rect x="12" y="2" width="2" height="9" fill="${color}"/><rect x="6" y="2" width="8" height="2" fill="${color}"/><rect x="3" y="10" width="4" height="3" fill="${color}"/><rect x="9" y="9" width="4" height="3" fill="${color}"/>`,
    musicOff: `<rect x="6" y="3" width="2" height="9" fill="#6B746E"/><rect x="3" y="10" width="4" height="3" fill="#6B746E"/><line x1="2" y1="2" x2="14" y2="14" stroke="#FF4A3D" stroke-width="2"/>`,
    sfxOn: `<polygon points="2,6 6,6 10,3 10,13 6,10 2,10" fill="${color}"/><rect x="12" y="5" width="2" height="6" fill="${color}"/>`,
    sfxOff: `<polygon points="2,6 6,6 10,3 10,13 6,10 2,10" fill="#6B746E"/><line x1="11" y1="5" x2="15" y2="11" stroke="#FF4A3D" stroke-width="2"/><line x1="15" y1="5" x2="11" y2="11" stroke="#FF4A3D" stroke-width="2"/>`,
    navMissoes: `<rect x="2" y="2" width="12" height="12" fill="none" stroke="${color}" stroke-width="2"/><rect x="4" y="5" width="3" height="3" fill="${color}"/><rect x="9" y="8" width="3" height="3" fill="${color}"/><rect x="7" y="6" width="2" height="2" fill="${color}"/>`,
    navRack: `<rect x="2" y="2" width="12" height="12" fill="none" stroke="${color}" stroke-width="2"/><rect x="4" y="5" width="8" height="2" fill="${color}"/><rect x="4" y="9" width="8" height="2" fill="${color}"/>`,
    navCofre: `<rect x="2" y="3" width="12" height="10" fill="none" stroke="${color}" stroke-width="2"/><rect x="6" y="6" width="4" height="4" fill="${color}"/><rect x="4" y="13" width="2" height="2" fill="${color}"/><rect x="10" y="13" width="2" height="2" fill="${color}"/>`,
    navMuseu: `<polygon points="8,1 1,5 15,5" fill="${color}"/><rect x="3" y="6" width="2" height="6" fill="${color}"/><rect x="7" y="6" width="2" height="6" fill="${color}"/><rect x="11" y="6" width="2" height="6" fill="${color}"/><rect x="1" y="13" width="14" height="2" fill="${color}"/>`,
    shop: `<rect x="3" y="4" width="10" height="6" fill="${color}"/><rect x="1" y="2" width="3" height="2" fill="${color}"/><rect x="4" y="12" width="2" height="2" fill="${color}"/><rect x="10" y="12" width="2" height="2" fill="${color}"/>`,
    cable: `<rect x="5" y="2" width="2" height="4" fill="${color}"/><rect x="9" y="2" width="2" height="4" fill="${color}"/><rect x="4" y="6" width="8" height="4" fill="${color}"/><rect x="7" y="10" width="2" height="5" fill="${color}"/>`,
    pwrRing: `
      <rect x="7" y="1" width="2" height="7" fill="${color}"/>
      <rect x="4" y="2" width="2" height="2" fill="${color}"/>
      <rect x="10" y="2" width="2" height="2" fill="${color}"/>
      <rect x="2" y="4" width="2" height="2" fill="${color}"/>
      <rect x="12" y="4" width="2" height="2" fill="${color}"/>
      <rect x="1" y="6" width="2" height="4" fill="${color}"/>
      <rect x="13" y="6" width="2" height="4" fill="${color}"/>
      <rect x="2" y="10" width="2" height="2" fill="${color}"/>
      <rect x="12" y="10" width="2" height="2" fill="${color}"/>
      <rect x="4" y="12" width="2" height="2" fill="${color}"/>
      <rect x="10" y="12" width="2" height="2" fill="${color}"/>
      <rect x="6" y="13" width="4" height="2" fill="${color}"/>
    `,
    reboot: `<path d="M13 8a5 5 0 1 1-1.5-3.5" fill="none" stroke="${color}" stroke-width="2"/><polygon points="13,1 13,6 8,6" fill="${color}"/>`,
    arrowRight: `<rect x="2" y="6" width="8" height="4" fill="${color}"/><polygon points="9,3 14,8 9,13" fill="${color}"/>`,
    guideSquare: `<rect x="2" y="2" width="12" height="12" fill="none" stroke="${color}" stroke-width="2"/><rect x="6" y="6" width="4" height="4" fill="${color}"/>`,
    lock: `<rect x="3" y="7" width="10" height="7" fill="${color}"/><rect x="5" y="3" width="6" height="4" fill="none" stroke="${color}" stroke-width="2"/><rect x="7" y="9" width="2" height="3" fill="#0E0F0E"/>`,
    screw: `<rect x="2" y="2" width="12" height="4" fill="${color}"/><rect x="5" y="6" width="6" height="8" fill="${color}"/><rect x="6" y="3" width="4" height="1.5" fill="#0E0F0E"/>`,
    goldBolt: `
      <rect x="2" y="1" width="12" height="4" fill="#FFB000"/><rect x="3" y="2" width="10" height="2" fill="#FFD23F"/>
      <rect x="7" y="1" width="2" height="2" fill="#A06F00"/><rect x="5" y="5" width="6" height="10" fill="#D98B00"/>
      <rect x="6" y="5" width="3" height="9" fill="#FFB000"/><rect x="5" y="7" width="6" height="1" fill="#8C5B00"/>
      <rect x="5" y="10" width="6" height="1" fill="#8C5B00"/><rect x="5" y="13" width="6" height="1" fill="#8C5B00"/>
    `,
    emptyBolt: `
      <rect x="2" y="1" width="12" height="4" fill="#2A302C"/><rect x="5" y="5" width="6" height="10" fill="#1F2421"/>
      <rect x="5" y="7" width="6" height="1" fill="#0E0F0E"/><rect x="5" y="10" width="6" height="1" fill="#0E0F0E"/>
    `,
    fan: `<rect x="7" y="1" width="2" height="5" fill="${color}"/><rect x="7" y="10" width="2" height="5" fill="${color}"/><rect x="1" y="7" width="5" height="2" fill="${color}"/><rect x="10" y="7" width="5" height="2" fill="${color}"/><rect x="6" y="6" width="4" height="4" fill="#6B746E"/>`,
    eject: `<polygon points="8,3 3,9 13,9" fill="${color}"/><rect x="3" y="11" width="10" height="2" fill="${color}"/>`,
    alert: `<polygon points="8,2 15,14 1,14" fill="none" stroke="${color}" stroke-width="2"/><rect x="7" y="6" width="2" height="4" fill="${color}"/><rect x="7" y="11" width="2" height="2" fill="${color}"/>`,
    bulb: `<rect x="5" y="2" width="6" height="7" fill="${color}"/><rect x="4" y="4" width="8" height="4" fill="${color}"/><rect x="6" y="10" width="4" height="2" fill="#9AA39C"/><rect x="6" y="13" width="4" height="1.5" fill="#6B746E"/>`,
    video: `<rect x="1" y="4" width="10" height="8" fill="${color}"/><polygon points="11,6 15,4 15,12 11,10" fill="${color}"/><polygon points="5,6 8,8 5,10" fill="#0E0F0E"/>`,
    proCrown: `<polygon points="2,12 2,5 5,8 8,3 11,8 14,5 14,12" fill="${color}"/><rect x="2" y="13" width="12" height="2" fill="${color}"/>`,
    drop: `<polygon points="8,1 3,9 8,15 13,9" fill="${color}"/><rect x="6" y="7" width="2" height="3" fill="#FDFDFD"/>`,
    trophy: `<rect x="4" y="2" width="8" height="6" fill="${color}"/><rect x="2" y="3" width="2" height="3" fill="${color}"/><rect x="12" y="3" width="2" height="3" fill="${color}"/><rect x="7" y="8" width="2" height="4" fill="${color}"/><rect x="4" y="12" width="8" height="2" fill="${color}"/>`,
    download: `<rect x="7" y="2" width="2" height="7" fill="${color}"/><polygon points="4,7 8,12 12,7" fill="${color}"/><rect x="2" y="13" width="12" height="2" fill="${color}"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" class="pixel-art inline-block shrink-0" aria-hidden="true">${shapes[name] ?? shapes.navRack}</svg>`;
}

export function powerButtonIcon(state: PowerButtonState): string {
  const colorMap: Record<PowerButtonState, string> = {
    OFF: '#6B746E',
    PRONTO: '#FFB000',
    TESTANDO: '#3DFF86',
    FALHA: '#FF4A3D',
  };
  return pxIcon('pwrRing', 28, colorMap[state]);
}

export function partThumbnailSvg(partId: PartId, bodyColor: string, roleColor: string): string {
  const isLiquid = partId === 'CDU_LIQ_3U' || partId === 'GPU_NODE_4U';
  const isPower = partId.startsWith('PDU') || partId.startsWith('UPS');
  const isGuide = partId === 'GUIDE_1U';
  let inner = '';
  if (isGuide) {
    inner = `<rect x="16" y="16" width="18" height="18" fill="none" stroke="#B38CFF" stroke-width="3"/><rect x="41" y="16" width="18" height="18" fill="none" stroke="#B38CFF" stroke-width="3"/><rect x="66" y="16" width="18" height="18" fill="none" stroke="#B38CFF" stroke-width="3"/>`;
  } else if (isPower) {
    inner = [16, 34, 52, 70]
      .map((x) => `<rect x="${x}" y="17" width="12" height="16" fill="#0E0F0E"/><rect x="${x + 4}" y="21" width="4" height="8" fill="${roleColor}"/>`)
      .join('');
  } else if (isLiquid) {
    inner = `<rect x="16" y="16" width="28" height="18" fill="#041014" stroke="#00E7FC" stroke-width="2"/><rect x="50" y="16" width="34" height="7" fill="#00E7FC"/><rect x="50" y="27" width="34" height="7" fill="#FF3DF0"/>`;
  } else {
    inner = `<rect x="14" y="18" width="8" height="8" fill="#3DFF86"/>` +
      [44, 56, 68, 80].map((x) => `<rect x="${x}" y="18" width="8" height="14" fill="#FFD23F"/>`).join('');
  }
  return `<svg viewBox="0 0 100 50" shape-rendering="crispEdges" class="pixel-art w-full h-12 rounded bg-[#0E0F0E] border border-[#343A36]" aria-hidden="true"><rect x="6" y="10" width="88" height="30" fill="${bodyColor}" stroke="#090A09" stroke-width="2"/>${inner}</svg>`;
}

export function officeDecorSceneSvg(decorTier: number): string {
  return `
    <svg viewBox="0 0 320 110" shape-rendering="crispEdges" class="pixel-art w-full h-28 rounded-lg border border-[#343A36] bg-[#0B1218]" aria-hidden="true">
      <rect x="0" y="84" width="320" height="26" fill="#181F26"/>
      <rect x="20" y="20" width="52" height="64" fill="#232B34" stroke="#425061" stroke-width="2"/>
      <rect x="26" y="28" width="40" height="8" fill="#00E7FC"/>
      <rect x="26" y="42" width="40" height="8" fill="#FCA835"/>
      <rect x="26" y="56" width="40" height="8" fill="#3DFF86"/>
      ${decorTier >= 1 ? `<rect x="96" y="66" width="18" height="18" fill="#FDFDFD"/><rect x="114" y="70" width="5" height="10" fill="none" stroke="#FDFDFD" stroke-width="2"/><rect x="100" y="58" width="3" height="6" fill="#9AA39C"/><rect x="106" y="55" width="3" height="8" fill="#9AA39C"/>` : ''}
      ${decorTier >= 2 ? `<rect x="140" y="18" width="46" height="32" fill="#181A19" stroke="#FCA835" stroke-width="2"/><rect x="148" y="26" width="30" height="4" fill="#00E7FC"/><rect x="148" y="34" width="20" height="4" fill="#3DFF86"/><rect x="206" y="66" width="18" height="18" fill="#A06F00"/><rect x="210" y="48" width="10" height="18" fill="#3DFF86"/><rect x="204" y="54" width="22" height="8" fill="#2FD0C0"/>` : ''}
      ${decorTier >= 3 ? `<rect x="18" y="18" width="56" height="3" fill="#FF3DF0"/><rect x="18" y="84" width="56" height="3" fill="#00E7FC"/>` : ''}
      ${decorTier >= 4 ? `<rect x="252" y="62" width="42" height="22" fill="#2E3430" stroke="#FFB000" stroke-width="2"/><rect x="262" y="48" width="22" height="14" fill="#FCA835"/><rect x="262" y="43" width="5" height="5" fill="#FCA835"/><rect x="279" y="43" width="5" height="5" fill="#FCA835"/><rect x="266" y="53" width="4" height="2" fill="#0E0F0E"/><rect x="275" y="53" width="4" height="2" fill="#0E0F0E"/>` : ''}
    </svg>
  `;
}
